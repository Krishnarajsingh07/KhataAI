'use strict';
const mongoose = require('mongoose');
const Business = require('../models/Business');

/**
 * Business scoping middleware (Phase 6/7 — business isolation).
 *
 * Resolves the business the request is acting on from (in order):
 *   • `businessId` query param
 *   • `businessId` in the JSON body
 *   • `x-business-id` request header
 *
 * Ownership is always verified against the JWT user. A business that belongs
 * to another user is rejected with 403 and a business that does not exist with
 * 404 — cross-business access is never allowed.
 *
 * When no businessId is supplied the request stays *unscoped* (legacy
 * behaviour) so existing single-business clients keep working. Every
 * business-owned controller merges `businessFilter(req)` into its queries, so
 * a scoped request only ever reads/writes its own business's records.
 */

const extractBusinessId = (req) => {
  const raw =
    req.query?.businessId ||
    (req.body && typeof req.body === 'object' ? req.body.businessId : '') ||
    req.headers?.['x-business-id'] ||
    '';
  return String(raw).trim();
};

/** Validate ownership for a business id. Returns { business } or { error }. */
const resolveBusiness = async (req, businessId) => {
  if (!mongoose.Types.ObjectId.isValid(businessId)) {
    return { error: { status: 400, message: 'Invalid business ID.' } };
  }
  const business = await Business.findById(businessId);
  if (!business) {
    return { error: { status: 404, message: 'Business not found.' } };
  }
  if (business.owner.toString() !== req.user._id.toString()) {
    return { error: { status: 403, message: 'Access denied. This business does not belong to you.' } };
  }
  if (!business.isActive) {
    return { error: { status: 404, message: 'Business not found.' } };
  }
  return { business };
};

const attachBusinessScope = async (req, res, next) => {
  try {
    const businessId = extractBusinessId(req);
    if (!businessId) {
      req.business = null;
      req.businessId = null;
      req.businessType = null;
      req.scoped = false;
      return next();
    }
    const { business, error } = await resolveBusiness(req, businessId);
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    req.business = business;
    req.businessId = business._id;
    req.businessType = business.businessType;
    req.scoped = true;
    return next();
  } catch (err) {
    console.error('attachBusinessScope:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

/**
 * Merge into a Mongo filter. `{}` when unscoped, `{ business: ObjectId }` when
 * the request carries a validated business.
 */
const businessFilter = (req) => (req.businessId ? { business: req.businessId } : {});

/**
 * Customer (and billing) APIs must always run against an authorized business.
 * Missing businessId is rejected so records cannot leak across businesses.
 */
const requireBusinessScope = (req, res, next) => {
  if (!req.businessId) {
    return res.status(400).json({
      success: false,
      message: 'Select a business to access customer records.',
    });
  }
  return next();
};

module.exports = {
  attachBusinessScope,
  resolveBusiness,
  businessFilter,
  extractBusinessId,
  requireBusinessScope,
};
