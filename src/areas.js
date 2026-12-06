/** URL prefix of the staff ERP. Everything else is the public website. */
export const ERP_BASE = '/erp';
export const isErpPath = (p) => p === ERP_BASE || p.startsWith(`${ERP_BASE}/`);

/**
 * The website and the ERP run as two routers inside one app. Moving between them is a
 * full page load, which also guarantees the ERP bundle only loads for staff.
 */
export const goToArea = (href) => window.location.assign(href);
