// Billing unit catalogue + label helper.
// Kept out of ServiceFormModal so that component module only exports components
// (react-refresh/only-export-components) and can be reused by billing pages.

export const UNIT_OPTIONS = [
  { value: 'hour',     label: 'Hour',         group: 'Time' },
  { value: 'day',      label: 'Day',          group: 'Time' },
  { value: 'km',       label: 'KM',           group: 'Distance' },
  { value: 'trip',     label: 'Trip',         group: 'Distance' },
  { value: 'bigha',    label: 'Bigha',        group: 'Area' },
  { value: 'acre',     label: 'Acre',         group: 'Area' },
  { value: 'hectare',  label: 'Hectare',      group: 'Area' },
  { value: 'kg',       label: 'KG',           group: 'Weight' },
  { value: 'gram',     label: 'Gram',         group: 'Weight' },
  { value: 'tonne',    label: 'Tonne',        group: 'Weight' },
  { value: 'litre',    label: 'Litre',        group: 'Volume' },
  { value: 'ml',       label: 'ML',           group: 'Volume' },
  { value: 'piece',    label: 'Piece',        group: 'Count' },
  { value: 'pair',     label: 'Pair',         group: 'Count' },
  { value: 'box',      label: 'Box',          group: 'Count' },
  { value: 'packet',   label: 'Packet',       group: 'Count' },
  { value: 'bag',      label: 'Bag',          group: 'Count' },
  { value: 'bottle',   label: 'Bottle',       group: 'Count' },
  { value: 'plate',    label: 'Plate',        group: 'Count' },
  { value: 'glass',    label: 'Glass',        group: 'Count' },
  { value: 'quantity', label: 'Quantity',     group: 'Other' },
  { value: 'fixed',    label: 'Fixed Price',  group: 'Other' },
  { value: 'custom',   label: 'Custom…',      group: 'Other' },
];

/** Returns the display label for a unit value + optional customUnit string */
export function unitDisplayLabel(unit, customUnit) {
  if (unit === 'custom') return customUnit || 'Custom';
  return UNIT_OPTIONS.find((u) => u.value === unit)?.label || unit;
}
