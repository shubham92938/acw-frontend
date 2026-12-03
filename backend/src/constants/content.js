/**
 * Default public-website service content. Seeded once and fully editable from
 * the ERP (Settings → Public Website). Contains no invented statistics,
 * prices, credentials or testimonials.
 */
export const DEFAULT_SERVICES = [
  {
    slug: 'residential-construction', title: 'Residential Construction', icon: 'Building2', order: 1, featured: true,
    shortDescription: 'End-to-end construction of independent houses, duplexes and villas — from foundation to handover.',
    description: 'We take on complete residential construction, coordinating structure, masonry, services and finishing under one accountable team. Every project is tracked stage by stage, with daily site records and transparent material and labour billing.',
    included: ['Site preparation and excavation', 'Foundation, plinth and RCC structure', 'Brickwork, plastering and roofing', 'Electrical and plumbing coordination', 'Flooring, painting and finishing', 'Final inspection and handover'],
    benefits: ['One accountable team from start to finish', 'Stage-wise progress updates', 'Billing based on verified site supply'],
  },
  {
    slug: 'house-design-planning', title: 'House Design & Planning', icon: 'PencilRuler', order: 2, featured: true,
    shortDescription: 'Practical floor plans and elevations designed around your plot, family and budget.',
    description: 'Our design process starts with your plot dimensions, family requirements and budget. We prepare floor-wise plans and elevations, revise them with you, and finalise an approved set before construction begins.',
    included: ['Requirement discussion and site study', 'Floor-wise layout planning', 'Front elevation concepts', 'Revisions until approval', 'Approved drawing set for construction'],
    benefits: ['Plans that respect Vastu and local norms on request', 'Clear version history of every revision', 'Designs prepared with construction in mind'],
  },
  {
    slug: 'architectural-design', title: 'Architectural Drawings', icon: 'DraftingCompass', order: 3, featured: true,
    shortDescription: 'Working drawings, sections and detailed architectural documentation for execution.',
    description: 'Detailed architectural drawings translate the approved plan into buildable instructions — working plans, sections, elevations, door and window schedules and detail sheets used by the site team.',
    included: ['Working floor plans', 'Sections and elevations', 'Door and window schedules', 'Staircase and toilet details', 'Municipal submission drawings on request'],
    benefits: ['Fewer on-site assumptions', 'Consistent drawings across all floors', 'Easier coordination with contractors'],
  },
  {
    slug: 'structural-design', title: 'Structural Design', icon: 'Layers', order: 4, featured: true,
    shortDescription: 'Safe, economical structural design for foundations, columns, beams and slabs.',
    description: 'Structural design covers the load-bearing skeleton of your building. Drawings specify foundation type, column layout, beam and slab reinforcement so the structure is safe and economical.',
    included: ['Soil and load considerations', 'Foundation design', 'Column and beam layout', 'Slab and staircase reinforcement details', 'Bar bending guidance for site'],
    benefits: ['Safety-first design approach', 'Optimised steel and concrete quantities', 'Drawings coordinated with architecture'],
  },
  {
    slug: 'material-supply', title: 'Construction Material Supply', icon: 'Package', order: 5, featured: true,
    shortDescription: 'Cement, steel, sand, aggregate, bricks and finishing materials supplied directly to your site.',
    description: 'We supply construction materials for your project at agreed rates and deliver them to site. Every delivery is recorded with quantity, rate and challan details so material billing reflects what actually reached your site.',
    included: ['Cement, TMT steel and binding wire', 'Sand, aggregate and bricks / blocks', 'Tiles, paint and finishing materials', 'Delivery to site with challan records'],
    benefits: ['Billing based on actual supplied quantity', 'Project-specific agreed rates', 'Planned vs supplied tracking'],
  },
  {
    slug: 'renovation-remodelling', title: 'Renovation & Remodelling', icon: 'Hammer', order: 6, featured: true,
    shortDescription: 'Extensions, additional floors, repairs and interior remodelling of existing buildings.',
    description: 'From adding a floor to remodelling kitchens and bathrooms, we assess the existing structure, plan the work and execute it with minimum disruption.',
    included: ['Structural assessment of existing building', 'Additional floor and extension work', 'Kitchen and bathroom remodelling', 'Waterproofing and repair work', 'Flooring and painting refresh'],
    benefits: ['Assessment before any demolition', 'Clear scope and change records', 'Work planned around occupancy'],
  },
  {
    slug: 'site-supervision', title: 'Site Supervision & Project Management', icon: 'ClipboardCheck', order: 7, featured: false,
    shortDescription: 'Qualified supervision, daily work records and quality checks for your construction site.',
    description: 'Our supervisors oversee daily work, labour, materials and quality on site. You receive progress updates while we coordinate stages, inspections and timelines.',
    included: ['Daily site supervision', 'Daily work register and photos', 'Quality checks at each stage', 'Labour and material coordination', 'Schedule and delay tracking'],
    benefits: ['Clear daily records of work done', 'Issues flagged and tracked early', 'Single point of contact'],
  },
];

export const DEFAULT_MESSAGE_TEMPLATES = [
  { key: 'invoice_issued', name: 'Invoice Issued', category: 'billing', channels: ['whatsapp', 'email'], whatsappTemplateName: 'invoice_issued', variables: ['customer_name', 'invoice_number', 'amount', 'due_date'], subject: 'Invoice {{invoice_number}} from ACW — Ajay Construction Works', body: 'Dear {{customer_name}}, your invoice {{invoice_number}} for {{amount}} has been issued. Due date: {{due_date}}. Thank you — ACW, Ajay Construction Works.' },
  { key: 'payment_reminder', name: 'Payment Reminder', category: 'collections', channels: ['whatsapp', 'email'], whatsappTemplateName: 'payment_reminder', variables: ['customer_name', 'invoice_number', 'outstanding', 'due_date'], subject: 'Payment reminder — {{invoice_number}}', body: 'Dear {{customer_name}}, this is a gentle reminder that {{outstanding}} is outstanding on invoice {{invoice_number}} (due {{due_date}}). Please ignore if already paid. — ACW' },
  { key: 'payment_receipt', name: 'Payment Receipt', category: 'billing', channels: ['whatsapp', 'email'], whatsappTemplateName: 'payment_receipt', variables: ['customer_name', 'receipt_number', 'amount', 'date'], subject: 'Receipt {{receipt_number}} — ACW', body: 'Dear {{customer_name}}, we have received {{amount}} on {{date}}. Receipt number {{receipt_number}}. Thank you — ACW, Ajay Construction Works.' },
  { key: 'site_report', name: 'Daily Site Update', category: 'site_ops', channels: ['whatsapp'], whatsappTemplateName: 'site_update', variables: ['customer_name', 'project_name', 'date', 'summary'], subject: 'Site update — {{project_name}}', body: 'Dear {{customer_name}}, site update for {{project_name}} on {{date}}: {{summary}} — ACW Site Team' },
  { key: 'quotation_shared', name: 'Quotation Shared', category: 'quotation', channels: ['whatsapp', 'email'], whatsappTemplateName: 'quotation_shared', variables: ['customer_name', 'estimate_number', 'amount', 'valid_until'], subject: 'Quotation {{estimate_number}} — ACW', body: 'Dear {{customer_name}}, please find quotation {{estimate_number}} for {{amount}}, valid until {{valid_until}}. — ACW, Ajay Construction Works' },
  { key: 'site_visit_scheduled', name: 'Site Visit Scheduled', category: 'site_ops', channels: ['whatsapp'], whatsappTemplateName: 'site_visit_scheduled', variables: ['customer_name', 'project_name', 'date_time'], subject: 'Site visit — {{project_name}}', body: 'Dear {{customer_name}}, a site visit for {{project_name}} is scheduled on {{date_time}}. — ACW' },
];

export const DEFAULT_HANDOVER_CHECKLIST = [
  'Final inspection completed', 'Snag list items resolved', 'Keys handed over', 'Electrical and plumbing tested',
  'Approved drawings handed over', 'Warranty / maintenance guidance shared', 'Final invoice settled or agreed',
];
