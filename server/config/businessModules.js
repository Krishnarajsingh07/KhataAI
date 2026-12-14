'use strict';

/**
 * Business-type configuration — the single source of truth for
 *   • which modules each business type may use, and
 *   • the business-specific terminology those modules expose.
 *
 * It is intentionally data-only (no DB, no I/O) so it can be unit-tested and
 * shared between the server and (mirrored) the client.
 *
 * The three operational business types the product supports are:
 *   • agricultural_shop — a shop that sells products from stock
 *   • grocery_shop      — a kirana / general store
 *   • tractor_business   — a service business that bills by equipment usage
 *
 * Each of the 9 legacy `Business.category` values maps onto exactly one type,
 * so existing businesses keep working after the migration.
 */

const BUSINESS_TYPES = ['agricultural_shop', 'grocery_shop', 'tractor_business'];

// Shop types sell products (inventory); the tractor type operates equipment.
const BUSINESS_TYPE_KIND = {
  agricultural_shop: 'shop',
  grocery_shop: 'shop',
  tractor_business: 'tractor',
};

// Canonical business type for the two billing/bill-type buckets.
const BILL_TYPES = ['shop', 'tractor'];

// Legacy category → business type. `other` defaults to a generic shop.
const CATEGORY_TO_TYPE = {
  agriculture: 'agricultural_shop',
  agricultural_chemicals: 'agricultural_shop',
  kirana: 'grocery_shop',
  general_store: 'grocery_shop',
  tractor_services: 'tractor_business',
  transport: 'tractor_business',
  equipment_rental: 'tractor_business',
  workshop: 'tractor_business',
  other: 'agricultural_shop',
};

const DEFAULT_BUSINESS_TYPE = 'agricultural_shop';

/** Every module key the app can show. Pages map a key → nav entry. */
const ALL_MODULES = [
  'dashboard',
  'customers',
  'transactions',
  'billing',
  'payments',
  'paymentPromises',
  'reminders',
  'assistant',
  'voice',
  'calls',
  'reports',
  'inventory',
  'productSales',
  'equipment',
];

// Shared baseline: every business gets the ledger, billing, payments,
// reminders, AI assistant and reports.
const COMMON_MODULES = [
  'dashboard',
  'customers',
  'transactions',
  'billing',
  'payments',
  'paymentPromises',
  'reminders',
  'assistant',
  'voice',
  'calls',
  'reports',
];

// Shop-only modules (measured in products / stock).
const SHOP_MODULES = [...COMMON_MODULES, 'inventory', 'productSales'];

// Tractor-only modules (measured in equipment usage / working hours).
const TRACTOR_MODULES = [...COMMON_MODULES, 'equipment'];

const MODULES_BY_TYPE = {
  agricultural_shop: SHOP_MODULES,
  grocery_shop: SHOP_MODULES,
  tractor_business: TRACTOR_MODULES,
};

/**
 * Business-specific terminology. Pages read these labels instead of hard-coded
 * words so a tractor business never says "Product"/"Inventory".
 */
const TERMINOLOGY_BY_TYPE = {
  agricultural_shop: {
    item: 'Product',
    items: 'Products',
    inventory: 'Inventory',
    stock: 'Stock',
    stockManagement: 'Stock Management',
    purchase: 'Purchase Management',
    sales: 'Sales',
    billing: 'Sales Billing',
    bill: 'Bill',
    bills: 'Bills',
    service: 'Service',
    services: 'Services',
    usage: 'Usage',
    workingHours: 'Quantity',
    equipment: 'Equipment',
    addItem: 'Add Product',
    noItems: 'No products yet',
  },
  grocery_shop: {
    item: 'Item',
    items: 'Items',
    inventory: 'Inventory',
    stock: 'Stock',
    stockManagement: 'Stock Management',
    purchase: 'Purchase Management',
    sales: 'Sales',
    billing: 'Sales Billing',
    bill: 'Bill',
    bills: 'Bills',
    service: 'Service',
    services: 'Services',
    usage: 'Usage',
    workingHours: 'Quantity',
    equipment: 'Equipment',
    addItem: 'Add Item',
    noItems: 'No items yet',
  },
  tractor_business: {
    item: 'Equipment',
    items: 'Equipment',
    inventory: 'Equipment',
    stock: 'Machinery',
    stockManagement: 'Equipment Management',
    purchase: 'Machinery Management',
    sales: 'Services',
    billing: 'Tractor Billing',
    bill: 'Tractor Bill',
    bills: 'Tractor Bills',
    service: 'Service',
    services: 'Services',
    usage: 'Usage',
    workingHours: 'Working Hours',
    equipment: 'Equipment',
    addItem: 'Add Equipment',
    noItems: 'No equipment yet',
  },
};

/**
 * Business-specific default item catalogue, seeded into "My Items" when a
 * business is created (and back-filled for existing businesses).
 *
 * A shop's catalogue is the set of PRODUCTS it sells; a tractor business's
 * catalogue is the EQUIPMENT + services it operates. Grocery and agricultural
 * products are deliberately absent from the tractor catalogue so the two never
 * mix. Items are plain data so they can be unit-tested and shared.
 *
 *   name        — display name (also the per-business uniqueness key)
 *   category    — free-text product/service group
 *   unit        — one of BILLING_UNITS (models/Service.js)
 *   rate        — selling price per unit
 *   costPrice   — optional purchase price per unit (0 = not captured)
 *   isEquipment — true for tractor assets measured in operating hours
 *   description — optional note
 */
const DEFAULT_ITEMS_BY_TYPE = {
  agricultural_shop: [
    { name: 'Urea',                        category: 'Fertilizer',    unit: 'bag',    rate: 300,  costPrice: 265,  description: 'Nitrogenous fertiliser (50 kg bag)' },
    { name: 'DAP',                         category: 'Fertilizer',    unit: 'bag',    rate: 1350, costPrice: 1200, description: 'Di-ammonium phosphate (50 kg bag)' },
    { name: 'NPK Fertilizer',              category: 'Fertilizer',    unit: 'bag',    rate: 1200, costPrice: 1050, description: 'Balanced NPK complex fertiliser (50 kg bag)' },
    { name: 'Seeds',                       category: 'Seeds',         unit: 'kg',     rate: 300,  costPrice: 250,  description: 'Certified crop seeds' },
    { name: 'Pesticides',                  category: 'Pesticide',     unit: 'bottle', rate: 500,  costPrice: 420,  description: 'Crop protection pesticide' },
    { name: 'Insecticides',                category: 'Insecticide',   unit: 'bottle', rate: 280,  costPrice: 230,  description: 'Insect control solution' },
    { name: 'Herbicides',                  category: 'Herbicide',     unit: 'bottle', rate: 350,  costPrice: 300,  description: 'Weed control solution' },
    { name: 'Fungicides',                  category: 'Fungicide',     unit: 'packet', rate: 200,  costPrice: 160,  description: 'Fungal disease control' },
    { name: 'Micronutrients',              category: 'Micronutrient', unit: 'packet', rate: 150,  costPrice: 120,  description: 'Micronutrient supplement' },
    { name: 'Other agricultural products', category: 'Other',         unit: 'piece',  rate: 100,  costPrice: 0,    description: 'Any other agricultural product' },
  ],
  grocery_shop: [
    { name: 'Rice',                    category: 'Grains',         unit: 'kg',     rate: 60,  costPrice: 50,  description: 'Rice per kilogram' },
    { name: 'Wheat',                   category: 'Grains',         unit: 'kg',     rate: 40,  costPrice: 32,  description: 'Wheat per kilogram' },
    { name: 'Flour',                   category: 'Grains',         unit: 'kg',     rate: 45,  costPrice: 38,  description: 'Atta / flour per kilogram' },
    { name: 'Sugar',                   category: 'Grocery',        unit: 'kg',     rate: 45,  costPrice: 40,  description: 'Sugar per kilogram' },
    { name: 'Salt',                    category: 'Grocery',        unit: 'kg',     rate: 25,  costPrice: 18,  description: 'Salt per kilogram' },
    { name: 'Cooking Oil',             category: 'Grocery',        unit: 'litre',  rate: 150, costPrice: 135, description: 'Edible cooking oil per litre' },
    { name: 'Pulses',                  category: 'Pulses',         unit: 'kg',     rate: 120, costPrice: 100, description: 'Dal / pulses per kilogram' },
    { name: 'Biscuits',                category: 'Packaged Food',  unit: 'packet', rate: 20,  costPrice: 16,  description: 'Biscuit packet' },
    { name: 'Soap',                    category: 'Household',      unit: 'piece',  rate: 35,  costPrice: 28,  description: 'Bathing / washing soap' },
    { name: 'Other grocery products',  category: 'Other',          unit: 'piece',  rate: 50,  costPrice: 0,   description: 'Any other grocery item' },
  ],
  tractor_business: [
    { name: 'Cultivator',                category: 'Equipment', unit: 'hour', rate: 600,  costPrice: 0, isEquipment: true,  description: 'Cultivator ploughing service' },
    { name: 'Plough',                    category: 'Equipment', unit: 'hour', rate: 500,  costPrice: 0, isEquipment: true,  description: 'Ploughing service' },
    { name: 'Rotavator',                 category: 'Equipment', unit: 'hour', rate: 800,  costPrice: 0, isEquipment: true,  description: 'Rotavator soil preparation' },
    { name: 'Harvester',                 category: 'Equipment', unit: 'hour', rate: 1200, costPrice: 0, isEquipment: true,  description: 'Harvesting service' },
    { name: 'Thresher',                  category: 'Equipment', unit: 'hour', rate: 900,  costPrice: 0, isEquipment: true,  description: 'Threshing service' },
    { name: 'Tractor Rental',            category: 'Service',   unit: 'hour', rate: 700,  costPrice: 0, description: 'Tractor on hourly rental' },
    { name: 'Transportation',            category: 'Service',   unit: 'trip', rate: 1500, costPrice: 0, description: 'Goods transportation per trip' },
    { name: 'Water Tanker',              category: 'Service',   unit: 'trip', rate: 800,  costPrice: 0, description: 'Water tanker delivery per trip' },
    { name: 'Land Preparation',          category: 'Service',   unit: 'acre', rate: 1500, costPrice: 0, description: 'Complete land preparation' },
    { name: 'Operator / Driver Charges', category: 'Service',   unit: 'day',  rate: 400,  costPrice: 0, description: 'Operator charges per day' },
  ],
};

/** Resolve a business type from a category (with a safe fallback). */
const deriveBusinessType = (category) => CATEGORY_TO_TYPE[category] || DEFAULT_BUSINESS_TYPE;

/** The default item catalogue for a business type (never returns undefined). */
const defaultItemsForType = (businessType) =>
  DEFAULT_ITEMS_BY_TYPE[businessType] || DEFAULT_ITEMS_BY_TYPE[DEFAULT_BUSINESS_TYPE];

/** Resolve the shop/tractor "kind" for a business type. */
const businessTypeKind = (businessType) =>
  BUSINESS_TYPE_KIND[businessType] || BUSINESS_TYPE_KIND[DEFAULT_BUSINESS_TYPE];

/** The bill type stored on every Bill: 'shop' | 'tractor'. */
const billTypeForBusinessType = (businessType) =>
  businessTypeKind(businessType) === 'tractor' ? 'tractor' : 'shop';

const modulesForType = (businessType) => MODULES_BY_TYPE[businessType] || MODULES_BY_TYPE[DEFAULT_BUSINESS_TYPE];

const terminologyForType = (businessType) =>
  TERMINOLOGY_BY_TYPE[businessType] || TERMINOLOGY_BY_TYPE[DEFAULT_BUSINESS_TYPE];

/** True when the module should be visible for the given business type. */
const isModuleEnabled = (businessType, moduleKey) => modulesForType(businessType).includes(moduleKey);

module.exports = {
  BUSINESS_TYPES,
  BUSINESS_TYPE_KIND,
  BILL_TYPES,
  CATEGORY_TO_TYPE,
  DEFAULT_BUSINESS_TYPE,
  ALL_MODULES,
  MODULES_BY_TYPE,
  TERMINOLOGY_BY_TYPE,
  DEFAULT_ITEMS_BY_TYPE,
  defaultItemsForType,
  deriveBusinessType,
  businessTypeKind,
  billTypeForBusinessType,
  modulesForType,
  terminologyForType,
  isModuleEnabled,
};
