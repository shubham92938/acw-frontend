export const PROJECT_STATUSES = ['enquiry', 'planning', 'design', 'quotation', 'approved', 'in_progress', 'on_hold', 'completed', 'handed_over', 'cancelled'];
export const PROJECT_TYPES = ['residential_house', 'duplex', 'villa', 'multi_storey_residential', 'renovation', 'commercial', 'design_only', 'other'];

export const DEFAULT_STAGES = [
  'Site preparation', 'Excavation', 'Foundation', 'Plinth work', 'RCC structure', 'Brickwork', 'Roofing',
  'Electrical work', 'Plumbing work', 'Plastering', 'Flooring', 'Doors and windows', 'Painting', 'Finishing',
  'Final inspection', 'Handover',
];
export const STAGE_STATUSES = ['not_started', 'in_progress', 'completion_requested', 'completed', 'on_hold'];

export const DESIGN_CATEGORIES = ['floor_plan', 'architectural', 'structural', 'electrical', 'plumbing', 'elevation', 'render_3d', 'reference', 'other'];
export const DESIGN_FLOORS = ['site', 'foundation', 'ground', 'first', 'second', 'third', 'fourth', 'terrace', 'all', 'not_applicable'];
export const DESIGN_STATUSES = ['draft', 'under_review', 'revision_requested', 'approved', 'rejected', 'archived'];

export const DOCUMENT_CATEGORIES = ['contract', 'permit', 'estimate', 'house_plan', 'design', 'invoice', 'receipt', 'site_photo', 'technical', 'expense_receipt', 'reference', 'handover', 'other'];

export const MATERIAL_CATEGORIES = ['cement', 'steel', 'sand', 'aggregate', 'bricks', 'blocks', 'tiles', 'paint', 'plumbing', 'electrical', 'wood', 'hardware', 'concrete', 'finishing', 'other'];
export const UNITS = ['bag', 'kg', 'ton', 'piece', 'cft', 'cum', 'sqft', 'sqm', 'rft', 'meter', 'litre', 'coil', 'box', 'lot', 'nos', 'trip', 'day', 'month', 'visit', 'lump_sum'];

export const ESTIMATE_CATEGORIES = ['materials', 'labour', 'architectural_design', 'structural_design', 'construction_services', 'additional_work', 'other', 'combined'];
export const ESTIMATE_SECTIONS = ['materials', 'labour', 'architectural_design', 'structural_design', 'construction_services', 'additional_work', 'other'];
export const ESTIMATE_STATUSES = ['draft', 'sent', 'approved', 'rejected', 'expired', 'superseded'];

export const INVOICE_CATEGORIES = ['material', 'labour', 'design', 'service', 'additional'];
export const INVOICE_STATUSES = ['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled'];
export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'upi', 'cheque', 'other'];

export const EXPENSE_CATEGORIES = ['material', 'labour', 'transportation', 'equipment_rental', 'design', 'site', 'administrative', 'other'];
export const EXPENSE_STATUSES = ['draft', 'pending', 'approved', 'rejected'];

export const LABOUR_CATEGORIES = ['mason', 'helper', 'carpenter', 'bar_bender', 'shuttering', 'electrician', 'plumber', 'painter', 'tile_worker', 'welder', 'supervisor', 'other'];
export const ATTENDANCE_STATUSES = ['present', 'absent', 'half_day', 'leave', 'holiday'];

export const DPR_STATUSES = ['draft', 'submitted', 'correction_requested', 'reviewed', 'approved'];
export const ISSUE_PRIORITIES = ['low', 'medium', 'high', 'critical'];
export const ISSUE_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
export const VISIT_STATUSES = ['scheduled', 'completed', 'rescheduled', 'cancelled'];
export const ADDITIONAL_WORK_STATUSES = ['requested', 'estimated', 'customer_approved', 'customer_rejected', 'in_progress', 'completed', 'cancelled'];
export const TASK_STATUSES = ['todo', 'in_progress', 'completion_requested', 'completed', 'cancelled'];

export const ENQUIRY_STATUSES = ['new', 'contacted', 'site_visit_scheduled', 'quoted', 'converted', 'closed', 'spam'];
export const ENQUIRY_SOURCES = ['quote_form', 'contact_form', 'design_enquiry', 'material_enquiry', 'service_enquiry', 'phone', 'walk_in', 'referral', 'other'];
export const CUSTOMER_STATUSES = ['lead', 'active', 'inactive', 'archived'];
export const CUSTOMER_SOURCES = ['website', 'referral', 'walk_in', 'phone', 'social_media', 'repeat', 'other'];

export const COMM_CHANNELS = ['call', 'whatsapp', 'email', 'sms', 'meeting', 'note'];
export const COMM_STATUSES = ['logged', 'queued', 'sent', 'delivered', 'read', 'failed', 'not_configured'];
