'use strict';
const mongoose = require('mongoose');
const Business  = require('../models/Business');
const Service   = require('../models/Service');
const Equipment = require('../models/Equipment');
const { BUSINESS_CATEGORIES, CATEGORY_ICONS } = require('../models/Business');
const Customer  = require('../models/Customer');
const Transaction = require('../models/Transaction');
const Bill      = require('../models/Bill');
const Reminder  = require('../models/Reminder');
const AuditLog  = require('../models/AuditLog');
const {
  BUSINESS_TYPES,
  MODULES_BY_TYPE,
  TERMINOLOGY_BY_TYPE,
  deriveBusinessType,
  businessTypeKind,
  billTypeForBusinessType,
  defaultItemsForType,
} = require('../config/businessModules');

// ─── Helpers ───────────────────────────────────────────────────────────────

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected.' });
    return false;
  }
  return true;
};

// Normalize business name: trim and collapse multiple spaces
const normalizeBusinessName = (name) => name.trim().replace(/\s+/g, ' ');

// Helper: check if a name already exists for this owner (case-insensitive)
const checkExistingBusinessName = async (ownerId, name, excludeId = null) => {
  const filter = {
    owner: ownerId,
    name: { $regex: new RegExp(`^${name}$`, 'i') },  // case-insensitive match
  };
  if (excludeId) filter._id = { $ne: excludeId };
  const existing = await Business.findOne(filter);
  return existing;
};

const assertBusinessOwner = async (businessId, userId, res) => {
  if (!mongoose.Types.ObjectId.isValid(businessId)) {
    res.status(400).json({ success: false, message: 'Invalid business ID.' });
    return null;
  }
  const biz = await Business.findById(businessId);
  if (!biz) {
    res.status(404).json({ success: false, message: 'Business not found.' });
    return null;
  }
  if (biz.owner.toString() !== userId.toString()) {
    res.status(403).json({ success: false, message: 'Access denied.' });
    return null;
  }
  if (!biz.isActive) {
    res.status(404).json({ success: false, message: 'Business not found.' });
    return null;
  }
  return biz;
};

// ─── GET /api/businesses ───────────────────────────────────────────────────
const getBusinesses = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const businesses = await Business.find({ owner: req.user._id, deletedAt: null })
      .sort({ isDefault: -1, createdAt: 1 });

    // Attach customer count per business so the switcher can show
    // "X customers · Month Year" under each name.
    const businessesWithCounts = await Promise.all(businesses.map(async (biz) => {
      const [customerCount, transactionCount, billCount] = await Promise.all([
        Customer.countDocuments({ owner: req.user._id, business: biz._id }),
        Transaction.countDocuments({ owner: req.user._id, business: biz._id, deletedAt: null }),
        Bill.countDocuments({ owner: req.user._id, business: biz._id, deletedAt: null }),
      ]);
      return {
        ...biz.toObject ? biz.toObject() : biz,
        customerCount,
        transactionCount,
        billCount,
      };
    }));

    return res.status(200).json({ success: true, count: businesses.length, businesses: businessesWithCounts });
  } catch (err) {
    console.error('getBusinesses:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── POST /api/businesses ──────────────────────────────────────────────────
const createBusiness = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const { name, category, ownerName, phone, address, gstNumber, description, seedTemplate = true, requestId } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim())
      return res.status(400).json({ success: false, message: 'Business name is required.' });
    if (!category || !BUSINESS_CATEGORIES.includes(category))
      return res.status(400).json({ success: false, message: `Category must be one of: ${BUSINESS_CATEGORIES.join(', ')}.` });

    // Normalize the name: trim and collapse multiple spaces into one
    const normalizedName = normalizeBusinessName(name);

    // Guard against a duplicate name (case-insensitive) before attempting create.
    // This gives a clean 409 instead of a raw E11000 MongoDB error.
    const existing = await checkExistingBusinessName(req.user._id, normalizedName);
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'You already have a business with this name. Please choose a different name.',
      });
    }

    // Idempotency: if a requestId was provided and a business was already created
    // with it, return that existing business instead of creating a duplicate.
    if (requestId) {
      const idempotent = await Business.findOne({ owner: req.user._id, requestId });
      if (idempotent) {
        return res.status(200).json({
          success: true,
          message: 'Business already created (idempotent replay).',
          business: idempotent,
        });
      }
    }

    // First business for this user becomes the default
    const existingCount = await Business.countDocuments({ owner: req.user._id });
    const isDefault = existingCount === 0;

    const business = await Business.create({
      owner:       req.user._id,
      name:        normalizedName,
      category,
      businessType: deriveBusinessType(category),
      ownerName:   typeof ownerName === 'string' ? ownerName.trim() : '',
      phone:       typeof phone     === 'string' ? phone.trim()     : '',
      address:     typeof address   === 'string' ? address.trim()   : '',
      gstNumber:   typeof gstNumber === 'string' ? gstNumber.trim() : '',
      description: typeof description === 'string' ? description.trim() : '',
      isActive:    true,
      isDefault,
      ...(requestId ? { requestId } : {}),
    });

    // Seed the business-type-specific default item catalogue for this business.
    // Idempotent (upsert on owner+business+name) so refreshing or re-running
    // never creates duplicates.
    let seededServicesCount = 0;
    let seededEquipmentCount = 0;
    if (seedTemplate) {
      const { inserted } = await Service.seedDefaultsForBusiness({
        owner:    req.user._id,
        business,
      });
      seededServicesCount = inserted;

      // Tractor / machinery businesses ALSO need real Equipment records — the
      // tractor bill line references an Equipment document, not a product, so
      // without this the billing dropdown had nothing to show.
      const { inserted: equipmentInserted } = await Equipment.seedDefaultsForBusiness({
        owner:    req.user._id,
        business,
      });
      seededEquipmentCount = equipmentInserted;
    }

    return res.status(201).json({
      success: true,
      message: 'Business created successfully.',
      business,
      seededServicesCount,
      seededEquipmentCount,
      icon: CATEGORY_ICONS[category] || '💼',
    });
  } catch (err) {
    // E11000 = duplicate key. Two cases:
    // 1. unique index on owner+name → 409 (duplicate business name)
    // 2. unique index on owner+requestId → 409 (double-submit / retry)
    if (err.code === 11000 && err.keyPattern) {
      if (err.keyPattern.name === 1) {
        return res.status(409).json({
          success: false,
          message: 'You already have a business with this name. Please choose a different name.',
        });
      }
      if (err.keyPattern.requestId === 1) {
        return res.status(409).json({
          success: false,
          message: 'A business with this request is already being created. Please wait.',
        });
      }
    }
    if (err.name === 'ValidationError')
      return res.status(400).json({ success: false, message: Object.values(err.errors).map((e) => e.message).join('. ') });
    console.error('createBusiness:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/businesses/:id ───────────────────────────────────────────────
const getBusinessById = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const biz = await assertBusinessOwner(req.params.id, req.user._id, res);
    if (!biz) return;
    return res.status(200).json({ success: true, business: biz });
  } catch (err) {
    console.error('getBusinessById:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── PUT /api/businesses/:id ───────────────────────────────────────────────
const updateBusiness = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const biz = await assertBusinessOwner(req.params.id, req.user._id, res);
    if (!biz) return;

    const { name, category, ownerName, phone, address, gstNumber, description, logoUrl, isActive } = req.body || {};

    if (name !== undefined) {
      if (!name.trim()) return res.status(400).json({ success: false, message: 'Business name cannot be empty.' });
      const trimmedName = name.trim();
      // Check for duplicate name (case-insensitive) among ACTIVE businesses of this owner
      const existing = await checkExistingBusinessName(req.user._id, trimmedName, biz._id);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: 'You already have a business with this name. Please choose a different name.',
        });
      }
      biz.name = trimmedName;
    }
    if (category !== undefined) {
      if (!BUSINESS_CATEGORIES.includes(category))
        return res.status(400).json({ success: false, message: 'Invalid category.' });
      biz.category = category;
    }
    if (ownerName   !== undefined) biz.ownerName   = ownerName.trim();
    if (phone       !== undefined) biz.phone       = phone.trim();
    if (address     !== undefined) biz.address     = address.trim();
    if (gstNumber   !== undefined) biz.gstNumber   = gstNumber.trim();
    if (description !== undefined) biz.description = description.trim();
    if (logoUrl     !== undefined) biz.logoUrl     = logoUrl.trim();
    if (isActive    !== undefined) biz.isActive    = Boolean(isActive);

    await biz.save();
    return res.status(200).json({ success: true, message: 'Business updated.', business: biz });
  } catch (err) {
    if (err.name === 'ValidationError')
      return res.status(400).json({ success: false, message: Object.values(err.errors).map((e) => e.message).join('. ') });
    console.error('updateBusiness:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── PATCH /api/businesses/:id/set-default ────────────────────────────────
// Marks a business as the owner's default (used for persistence across sessions)
const setDefault = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const biz = await assertBusinessOwner(req.params.id, req.user._id, res);
    if (!biz) return;

    // Clear previous default for this owner
    await Business.updateMany({ owner: req.user._id }, { isDefault: false });
    biz.isDefault = true;
    await biz.save();

    return res.status(200).json({ success: true, message: 'Default business updated.', business: biz });
  } catch (err) {
    console.error('setDefault:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/businesses/deleted ──────────────────────────────────────────
// List the owner's deleted businesses (only from the last 30 days).
const getDeletedBusinesses = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const deleted = await Business.find({
      owner: req.user._id,
      deletedAt: { $gt: thirtyDaysAgo },
    })
      .sort({ deletedAt: -1 });

    return res.status(200).json({
      success: true,
      count: deleted.length,
      deleted,
    });
  } catch (err) {
    console.error('getDeletedBusinesses error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── DELETE /api/businesses/:id ────────────────────────────────────────────
// Soft-delete a business: sets isActive=false and deletedAt=now.
// - Only the owner can delete.
// - Cannot delete the user's only active business.
// - If this business is the default, promotes another active business to default.
const deleteBusiness = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const { confirmName } = req.body || {};
    const biz = await assertBusinessOwner(req.params.id, req.user._id, res);
    if (!biz) return;

    if (!confirmName || confirmName.trim().toLowerCase() !== biz.name.toLowerCase()) {
      return res.status(400).json({
        success: false,
        message: 'Confirmation name does not match the business name.',
      });
    }

    // Cannot delete the user's only active business
    const activeCount = await Business.countDocuments({
      owner: req.user._id,
      isActive: true,
    });
    if (activeCount <= 1 && biz.isActive) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete your only active business. Add another business first.',
      });
    }

    // If this is the default, promote another active business to default
    if (biz.isDefault) {
      const another = await Business.findOne({
        owner: req.user._id,
        _id: { $ne: biz._id },
        isActive: true,
      }).sort({ createdAt: 1 });
      if (another) {
        another.isDefault = true;
        await another.save();
      }
    }

    biz.isActive = false;
    biz.isDefault = false;
    biz.deletedAt = new Date();
    biz.deletedBy = req.user._id;
    await biz.save();

    // Audit record
    try {
      await AuditLog.create({
        actor: req.user._id,
        action: 'business.soft-delete',
        targetType: 'Business',
        targetId: biz._id,
        targetName: biz.name,
        meta: { deletedBy: req.user._id, deletedAt: biz.deletedAt },
      });
    } catch (auditErr) {
      console.error('audit log error:', auditErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Business soft-deleted. It can be restored within 30 days.',
      business: biz,
    });
  } catch (err) {
    console.error('deleteBusiness:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── PATCH /api/businesses/:id/restore ─────────────────────────────────────
// Restore a soft-deleted business within 30 days of deletion.
const restoreBusiness = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const biz = await Business.findById(req.params.id);
    if (biz && biz.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    if (!biz) {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }
    if (biz.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    if (!biz.deletedAt) {
      return res.status(400).json({ success: false, message: 'Business is not deleted.' });
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    if (biz.deletedAt < thirtyDaysAgo) {
      return res.status(400).json({
        success: false,
        message: 'Business deletion is older than 30 days and cannot be restored.',
      });
    }

    // Name clash check: an active business with the same name (case-insensitive) blocks restore
    const clash = await Business.findOne({
      owner: req.user._id,
      _id: { $ne: biz._id },
      isActive: true,
      name: { $regex: new RegExp(`^${biz.name}$`, 'i') },
    });
    if (clash) {
      return res.status(409).json({
        success: false,
        message: `You already have an active business named "${biz.name}". Choose a different name before restoring.`,
        business: biz,
      });
    }

    biz.isActive = true;
    biz.deletedAt = null;
    biz.deletedBy = null;
    await biz.save();

    try {
      await AuditLog.create({
        actor: req.user._id,
        action: 'business.restore',
        targetType: 'Business',
        targetId: biz._id,
        targetName: biz.name,
        meta: { restoredBy: req.user._id },
      });
    } catch (auditErr) {
      console.error('audit log error:', auditErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Business restored.',
      business: biz,
    });
  } catch (err) {
    console.error('restoreBusiness:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/businesses/validate/:id ────────────────────────────────────
// Frontend calls this to verify that a stored businessId still belongs to the user
const validateAccess = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const biz = await Business.findOne({ _id: req.params.id, owner: req.user._id, isActive: true });
    if (!biz) return res.status(404).json({ success: false, message: 'Business not accessible.' });
    return res.status(200).json({ success: true, business: biz });
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid business ID.' });
  }
};

// ─── GET /api/businesses/meta ─────────────────────────────────────────────
// Returns category metadata (icons, labels, templates) + the business-type
// configuration (modules + terminology) — no DB hit. The client uses this to
// show only the modules that apply to the selected business and to pick the
// right wording (Product vs Equipment, Sales vs Services, …).
const getMeta = async (req, res) => {
  const labels = {
    tractor_services:       'Tractor Services',
    transport:              'Truck / Transport',
    kirana:                 'Kirana / Grocery',
    agriculture:            'Agriculture',
    workshop:               'Workshop / Mechanic',
    equipment_rental:       'Equipment Rental',
    general_store:          'General Store',
    agricultural_chemicals: 'Kheti Ki Dawa',
    electronics:            'Electronics Shop',
    clothing:               'Clothing Shop',
    hardware:               'Hardware & Building Material',
    dairy:                  'Dairy & Milk',
    automobile:             'Automobile / Repair',
    restaurant:             'Restaurant / Food',
    other:                  'Other',
  };

  // Launch from whichever business is selected so the client never has to
  // hard-code the mapping.
  const selectedBusiness = req.business || null;
  const selectedType = selectedBusiness?.businessType || null;

  return res.status(200).json({
    success: true,
    categories: BUSINESS_CATEGORIES.map((c) => ({
      value:        c,
      label:        labels[c],
      icon:         CATEGORY_ICONS[c],
      // The catalogue actually seeded for a business of this category.
      template:     defaultItemsForType(deriveBusinessType(c), c),
      businessType: deriveBusinessType(c),
    })),
    // The full business-type → { modules, terminology, kind, billType } map.
    businessTypes: BUSINESS_TYPES.reduce((acc, type) => {
      acc[type] = {
        kind:        businessTypeKind(type),
        billType:    billTypeForBusinessType(type),
        modules:     MODULES_BY_TYPE[type],
        terminology: TERMINOLOGY_BY_TYPE[type],
      };
      return acc;
    }, {}),
    selectedBusinessType: selectedType,
  });
};

module.exports = { getBusinesses, createBusiness, getBusinessById, updateBusiness, setDefault, deleteBusiness, restoreBusiness, validateAccess, getMeta, getDeletedBusinesses };
