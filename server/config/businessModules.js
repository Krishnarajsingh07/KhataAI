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
// The retail categories added later (electronics … restaurant) are all "shops"
// that sell products, so they reuse the existing grocery_shop type — no new
// module set or billing branch is introduced for them.
const CATEGORY_TO_TYPE = {
  agriculture: 'agricultural_shop',
  agricultural_chemicals: 'agricultural_shop',
  kirana: 'grocery_shop',
  general_store: 'grocery_shop',
  electronics: 'grocery_shop',
  clothing: 'grocery_shop',
  hardware: 'grocery_shop',
  dairy: 'grocery_shop',
  automobile: 'grocery_shop',
  restaurant: 'grocery_shop',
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

/**
 * Shared tractor catalogue — the single source of truth for pricing across both
 * the Billing product catalogue (Service) and the Equipment master.
 *
 * Price is defined ONCE here, in `rate`. Both catalogues below derive from this
 * list so Cultivator (and every other item) can never show ₹600 in Billing and
 * ₹1,200 in Equipment again.
 *
 *   name        — display name (also the per-business uniqueness key)
 *   type        — machine class for equipment rows (Tractor, Rotavator, …)
 *   category    — 'Equipment' for equipment rows, 'Service' otherwise
 *   unit        — one of BILLING_UNITS (models/Service.js)
 *   rate        — selling price per unit (hour/trip/acre/day) — THE single price
 *   costPrice   — optional purchase price per unit (0 = not captured)
 *   isEquipment — true for tractor assets measured in operating hours
 *   description — optional note
 */
const TRACTOR_CATALOGUE = [
  { name: 'Cultivator',              type: 'Cultivator',       category: 'Equipment', unit: 'hour', rate: 600,  costPrice: 0, isEquipment: true, description: 'Cultivator ploughing service' },
  { name: 'Plough',                  type: 'Plough',           category: 'Equipment', unit: 'hour', rate: 500,  costPrice: 0, isEquipment: true, description: 'Ploughing service' },
  { name: 'Rotavator',               type: 'Rotavator',        category: 'Equipment', unit: 'hour', rate: 800,  costPrice: 0, isEquipment: true, description: 'Rotavator soil preparation' },
  { name: 'Harvester',               type: 'Harvester',        category: 'Equipment', unit: 'hour', rate: 1200, costPrice: 0, isEquipment: true, description: 'Harvesting service' },
  { name: 'Thresher',                type: 'Thresher',         category: 'Equipment', unit: 'hour', rate: 900,  costPrice: 0, isEquipment: true, description: 'Threshing service' },
  { name: 'Seed Drill',              type: 'Seed Drill',       category: 'Equipment', unit: 'hour', rate: 650,  costPrice: 0, isEquipment: true, description: 'Seed drilling / sowing' },
  { name: 'Tractor Rental',          type: 'Tractor',          category: 'Equipment', unit: 'hour', rate: 700,  costPrice: 0, isEquipment: true, description: 'Tractor on hourly rental' },
  { name: 'Trolley',                 type: 'Trolley',          category: 'Equipment', unit: 'trip', rate: 1500, costPrice: 0, isEquipment: true, description: 'Trolley / transportation per trip' },
  { name: 'Transportation',          type: 'Transportation',   category: 'Service',   unit: 'trip', rate: 1500, costPrice: 0, description: 'Goods transportation per trip' },
  { name: 'Water Tanker',            type: 'Water Tanker',     category: 'Service',   unit: 'trip', rate: 800,  costPrice: 0, description: 'Water tanker delivery per trip' },
  { name: 'Land Preparation',        type: 'Land Preparation', category: 'Service',   unit: 'acre', rate: 1500, costPrice: 0, description: 'Complete land preparation' },
  { name: 'Operator / Driver Charges', type: 'Operator / Driver Charges', category: 'Service', unit: 'day', rate: 400,  costPrice: 0, description: 'Operator charges per day' },
];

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
  tractor_business: TRACTOR_CATALOGUE.map(({ type, ...svc }) => svc),
};

/**
 * Category-specific overrides for the default item catalogue.
 *
 * Defaults were originally keyed only on business TYPE (shop vs tractor), so
 * an electronics shop and a dairy shop both received the grocery list. This map
 * lets a specific category seed its own relevant catalogue; any category that
 * is absent here falls back to its business type's list. Purely additive — the
 * seeder only ever inserts, so no existing item is affected.
 */
const DEFAULT_ITEMS_BY_CATEGORY = {
  electronics: [
    { name: 'Mobile Phone',    category: 'Mobiles',     unit: 'piece',  rate: 12000, costPrice: 11000, description: 'Smartphone handset' },
    { name: 'Charger',         category: 'Accessories', unit: 'piece',  rate: 500,   costPrice: 380,   description: 'Charger / adapter' },
    { name: 'Earphones',       category: 'Accessories', unit: 'piece',  rate: 600,   costPrice: 450,   description: 'Wired or wireless earphones' },
    { name: 'Mobile Cover',    category: 'Accessories', unit: 'piece',  rate: 250,   costPrice: 150,   description: 'Protective cover / case' },
    { name: 'Power Bank',      category: 'Accessories', unit: 'piece',  rate: 1500,  costPrice: 1200,  description: 'Portable power bank' },
    { name: 'Home Appliance',  category: 'Appliances',  unit: 'piece',  rate: 5000,  costPrice: 4400,  description: 'Small home appliance' },
    { name: 'Other electronics', category: 'Other',     unit: 'piece',  rate: 1000,  costPrice: 0,     description: 'Any other electronic item' },
  ],
  clothing: [
    { name: 'Shirt',        category: 'Tops',        unit: 'piece', rate: 700,  costPrice: 500, description: 'Full-sleeve / half-sleeve shirt' },
    { name: 'T-Shirt',      category: 'Tops',        unit: 'piece', rate: 450,  costPrice: 300, description: 'Cotton T-shirt' },
    { name: 'Trousers',     category: 'Bottoms',     unit: 'piece', rate: 900,  costPrice: 650, description: 'Formal / casual trousers' },
    { name: 'Jeans',        category: 'Bottoms',     unit: 'piece', rate: 1200, costPrice: 900, description: 'Denim jeans' },
    { name: 'Saree',        category: 'Ethnic',      unit: 'piece', rate: 1500, costPrice: 1100, description: 'Saree' },
    { name: 'Kurta',        category: 'Ethnic',      unit: 'piece', rate: 800,  costPrice: 600, description: 'Kurta / kurti' },
    { name: 'Shoes',        category: 'Footwear',    unit: 'pair',  rate: 1400, costPrice: 1000, description: 'Footwear per pair' },
    { name: 'Accessories',  category: 'Accessories', unit: 'piece', rate: 300,  costPrice: 200, description: 'Belt, cap, scarf, etc.' },
  ],
  hardware: [
    { name: 'Cement',    category: 'Building Material', unit: 'bag',    rate: 400,  costPrice: 360, description: 'Cement per 50 kg bag' },
    { name: 'Sand',      category: 'Building Material', unit: 'tonne',  rate: 2500, costPrice: 2000, description: 'Sand per tonne' },
    { name: 'Bricks',    category: 'Building Material', unit: 'piece',  rate: 8,    costPrice: 6,   description: 'Brick per piece' },
    { name: 'Paint',     category: 'Finishing',         unit: 'litre',  rate: 350,  costPrice: 290, description: 'Wall paint per litre' },
    { name: 'Pipes',     category: 'Plumbing',          unit: 'piece',  rate: 250,  costPrice: 190, description: 'PVC / GI pipe' },
    { name: 'Steel',     category: 'Building Material', unit: 'kg',     rate: 70,   costPrice: 62,  description: 'TMT steel per kilogram' },
    { name: 'Tools',     category: 'Tools',             unit: 'piece',  rate: 500,  costPrice: 380, description: 'Hand tools' },
    { name: 'Other hardware', category: 'Other',        unit: 'piece',  rate: 200,  costPrice: 0,   description: 'Any other hardware item' },
  ],
  dairy: [
    { name: 'Milk',    category: 'Dairy', unit: 'litre',  rate: 60,  costPrice: 50,  description: 'Fresh milk per litre' },
    { name: 'Curd',    category: 'Dairy', unit: 'kg',     rate: 80,  costPrice: 65,  description: 'Curd / dahi per kilogram' },
    { name: 'Paneer',  category: 'Dairy', unit: 'kg',     rate: 400, costPrice: 340, description: 'Paneer per kilogram' },
    { name: 'Ghee',    category: 'Dairy', unit: 'litre',  rate: 650, costPrice: 560, description: 'Ghee per litre' },
    { name: 'Butter',  category: 'Dairy', unit: 'packet', rate: 60,  costPrice: 50,  description: 'Butter per packet' },
    { name: 'Lassi',   category: 'Dairy', unit: 'bottle', rate: 40,  costPrice: 30,  description: 'Buttermilk / lassi' },
    { name: 'Other dairy products', category: 'Other', unit: 'packet', rate: 50, costPrice: 0, description: 'Any other dairy item' },
  ],
  automobile: [
    { name: 'Spare Part',     category: 'Spare Parts', unit: 'piece', rate: 800,  costPrice: 650,  description: 'Vehicle spare part' },
    { name: 'Engine Oil',     category: 'Lubricants',  unit: 'litre', rate: 450,  costPrice: 380,  description: 'Engine oil per litre' },
    { name: 'Tyre',           category: 'Tyres',       unit: 'piece', rate: 2500, costPrice: 2100, description: 'Tyre per piece' },
    { name: 'Battery',        category: 'Electricals', unit: 'piece', rate: 4500, costPrice: 3900, description: 'Vehicle battery' },
    { name: 'Repair Service', category: 'Labour',      unit: 'hour',  rate: 400,  costPrice: 0,    description: 'Repair / servicing labour' },
    { name: 'Labour Charges', category: 'Labour',      unit: 'day',   rate: 600,  costPrice: 0,    description: 'Mechanic labour per day' },
    { name: 'Other spares',   category: 'Other',       unit: 'piece', rate: 500,  costPrice: 0,    description: 'Any other spare part' },
  ],
  restaurant: [
    { name: 'Veg Thali',    category: 'Main Course', unit: 'plate',    rate: 150, costPrice: 100, description: 'Full veg thali' },
    { name: 'Roti',         category: 'Breads',      unit: 'piece',    rate: 12,  costPrice: 7,   description: 'Chapati / roti' },
    { name: 'Rice Plate',   category: 'Main Course', unit: 'plate',    rate: 120, costPrice: 80,  description: 'Rice plate' },
    { name: 'Curry',        category: 'Main Course', unit: 'plate',    rate: 180, costPrice: 120, description: 'Curry / sabzi' },
    { name: 'Tea',          category: 'Beverages',   unit: 'glass',    rate: 20,  costPrice: 10,  description: 'Tea per glass' },
    { name: 'Cold Drink',   category: 'Beverages',   unit: 'bottle',   rate: 40,  costPrice: 30,  description: 'Chilled beverage' },
    { name: 'Combo Meal',   category: 'Combos',      unit: 'plate',    rate: 250, costPrice: 170, description: 'Combo meal' },
    { name: 'Other item',   category: 'Other',       unit: 'piece',    rate: 50,  costPrice: 0,   description: 'Any other food item' },
  ],
};

/**
 * Default EQUIPMENT catalogue, seeded into the separate `Equipment` collection.
 *
 * Equipment is a different model from Service (products): a tractor bill line
 * references an `Equipment` document, not a product. Without this catalogue a
 * brand-new tractor business had an empty billing dropdown because nothing ever
 * created an Equipment record — only the (unrelated) Service catalogue was
 * seeded. Derived from TRACTOR_CATALOGUE so the hourly rate can never diverge
 * from the Billing product rate for the same item.
 *
 *   name             — display name (also the per-business uniqueness key)
 *   type             — machine class (Tractor, Rotavator, …)
 *   hourlyRate       — rate per working hour (0 = not set)
 *   fixedServiceRate — flat charge for a fixed-price job (0 = not set)
 *   description      — optional note
 */
const DEFAULT_EQUIPMENT_BY_TYPE = {
  tractor_business: TRACTOR_CATALOGUE.filter((i) => i.category === 'Equipment').map((i) => ({
    name: i.name,
    type: i.type,
    hourlyRate: i.rate,
    fixedServiceRate: i.unit === 'trip' ? i.rate : 0,
    description: i.description,
  })),
};

/** Resolve a business type from a category (with a safe fallback). */
const deriveBusinessType = (category) => CATEGORY_TO_TYPE[category] || DEFAULT_BUSINESS_TYPE;

/**
 * The default item catalogue for a business, resolved category-first then by
 * type. Never returns undefined.
 */
const defaultItemsForType = (businessType, category) =>
  (category && DEFAULT_ITEMS_BY_CATEGORY[category]) ||
  DEFAULT_ITEMS_BY_TYPE[businessType] ||
  DEFAULT_ITEMS_BY_TYPE[DEFAULT_BUSINESS_TYPE];

/** The default EQUIPMENT catalogue for a business type (never returns undefined). */
const defaultEquipmentForType = (businessType) =>
  DEFAULT_EQUIPMENT_BY_TYPE[businessType] || [];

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
  DEFAULT_ITEMS_BY_CATEGORY,
  DEFAULT_EQUIPMENT_BY_TYPE,
  defaultItemsForType,
  defaultEquipmentForType,
  deriveBusinessType,
  businessTypeKind,
  billTypeForBusinessType,
  modulesForType,
  terminologyForType,
  isModuleEnabled,
};
