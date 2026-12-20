/**
 * Business-type configuration (client mirror of server/config/businessModules.js).
 *
 * Single source of truth for which modules each business type shows and the
 * terminology used inside them. Kept data-only so pages can read labels
 * dynamically instead of hard-coding "Product"/"Inventory" everywhere.
 */

export const BUSINESS_TYPES = ['agricultural_shop', 'grocery_shop', 'tractor_business'];

export const BUSINESS_TYPE_KIND = {
  agricultural_shop: 'shop',
  grocery_shop: 'shop',
  tractor_business: 'tractor',
};

export const CATEGORY_TO_TYPE = {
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

export const DEFAULT_BUSINESS_TYPE = 'agricultural_shop';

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

const SHOP_MODULES = [...COMMON_MODULES, 'inventory', 'productSales'];
const TRACTOR_MODULES = [...COMMON_MODULES, 'equipment'];

export const MODULES_BY_TYPE = {
  agricultural_shop: SHOP_MODULES,
  grocery_shop: SHOP_MODULES,
  tractor_business: TRACTOR_MODULES,
};

/**
 * Shared tractor catalogue — the single source of truth for pricing across both
 * the Billing product catalogue (Service) and the Equipment master (mirrors
 * server/config/businessModules.js, single-sourced there).
 *
 * Price is defined ONCE here, in `rate`. Both lists below derive from it.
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
  { name: 'Transportation',          type: 'Transportation',   category: 'Service',   unit: 'trip', rate: 1500, costPrice: 0, isEquipment: false, description: 'Goods transportation per trip' },
  { name: 'Water Tanker',            type: 'Water Tanker',     category: 'Service',   unit: 'trip', rate: 800,  costPrice: 0, isEquipment: false, description: 'Water tanker delivery per trip' },
  { name: 'Land Preparation',        type: 'Land Preparation', category: 'Service',   unit: 'acre', rate: 1500, costPrice: 0, isEquipment: false, description: 'Complete land preparation' },
  { name: 'Operator / Driver Charges', type: 'Operator / Driver Charges', category: 'Service', unit: 'day', rate: 400,  costPrice: 0, isEquipment: false, description: 'Operator charges per day' },
];

export const TERMINOLOGY_BY_TYPE = {
  agricultural_shop: {
    item: 'Product',
    items: 'Products',
    inventory: 'Inventory',
    stock: 'Stock',
    stockManagement: 'Inventory',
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
    stockManagement: 'Inventory',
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
    stockManagement: 'Equipment',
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

export const BUSINESS_TYPE_LABELS = {
  agricultural_shop: 'Agricultural Shop',
  grocery_shop: 'Grocery / Kirana Shop',
  tractor_business: 'Tractor / Equipment Business',
};

export const BUSINESS_TYPE_ICONS = {
  agricultural_shop: '🌾',
  grocery_shop: '🏪',
  tractor_business: '🚜',
};

/** The single source of tractor item prices (Billing and Equipment share it). */
export const TRACTOR_CATALOGUE_LIST = TRACTOR_CATALOGUE;

/** Equipment-facing list derived from TRACTOR_CATALOGUE_LIST. */
export const TRACTOR_EQUIPMENT_LIST = TRACTOR_CATALOGUE.filter((i) => i.category === 'Equipment').map((i) => ({
  name: i.name,
  type: i.type,
  hourlyRate: i.rate,
  fixedServiceRate: i.unit === 'trip' ? i.rate : 0,
  description: i.description,
}));

export { TRACTOR_CATALOGUE };

export const deriveBusinessType = (category) =>
  CATEGORY_TO_TYPE[category] || DEFAULT_BUSINESS_TYPE;

export const businessTypeKind = (businessType) =>
  BUSINESS_TYPE_KIND[businessType] || BUSINESS_TYPE_KIND[DEFAULT_BUSINESS_TYPE];

export const billTypeForBusinessType = (businessType) =>
  businessTypeKind(businessType) === 'tractor' ? 'tractor' : 'shop';

export const modulesForType = (businessType) =>
  MODULES_BY_TYPE[businessType] || MODULES_BY_TYPE[DEFAULT_BUSINESS_TYPE];

export const terminologyForType = (businessType) =>
  TERMINOLOGY_BY_TYPE[businessType] || TERMINOLOGY_BY_TYPE[DEFAULT_BUSINESS_TYPE];

export const isModuleEnabled = (businessType, moduleKey) =>
  modulesForType(businessType).includes(moduleKey);

/**
 * Resolve the business type for a business object, preferring the explicit
 * `businessType` field and falling back to the legacy `category`.
 */
export const resolveBusinessType = (business) =>
  business?.businessType || deriveBusinessType(business?.category);
