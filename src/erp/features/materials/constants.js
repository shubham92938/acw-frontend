export const MATERIAL_CATEGORIES = ['cement', 'steel', 'sand', 'aggregate', 'bricks', 'blocks', 'tiles', 'paint', 'plumbing', 'electrical', 'wood', 'hardware', 'concrete', 'finishing', 'other'];
export const UNITS = ['bag', 'kg', 'ton', 'piece', 'cft', 'cum', 'sqft', 'sqm', 'rft', 'meter', 'litre', 'coil', 'box', 'lot', 'nos', 'trip', 'day', 'month', 'visit', 'lump_sum'];
export const SUPPLY_TYPES = ['delivery', 'return', 'correction'];
export const BILLING_STATUSES = ['unbilled', 'invoiced', 'not_billable'];
/** Accepts "1234", "1,234.5" — the server re-validates and converts to paise / milli-units. */
export const DECIMAL = /^-?\d{1,12}(\.\d{1,3})?$/;
export const clean = (v) => String(v ?? '').replace(/,/g, '').trim();
