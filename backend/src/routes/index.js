import { Router } from 'express';
import { authenticate, requirePermission as can, requireOwner } from '../middleware/auth.js';
import { publicFormLimiter, uploadMiddleware, validate } from '../middleware/common.js';
import authRoutes from './auth.routes.js';
import * as pub from '../controllers/public.controller.js';
import * as team from '../controllers/team.controller.js';
import * as settings from '../controllers/settings.controller.js';
import * as crm from '../controllers/crm.controller.js';
import * as proj from '../controllers/project.controller.js';
import * as design from '../controllers/design.controller.js';
import * as mat from '../controllers/material.controller.js';
import * as bill from '../controllers/billing.controller.js';
import * as pay from '../controllers/payment.controller.js';
import * as ops from '../controllers/ops.controller.js';
import * as comms from '../controllers/comms.controller.js';
import * as ins from '../controllers/insights.controller.js';

const r = Router();
/** Multipart bodies: JSON-encoded array/object fields are decoded after multer. */
const decodeJsonFields = (req, _res, next) => {
  for (const [k, v] of Object.entries(req.body || {})) {
    if (typeof v === 'string' && /^\s*[[{]/.test(v)) { try { req.body[k] = JSON.parse(v); } catch { /* keep raw */ } }
  }
  next();
};
const upload = (n = 10) => {
  const m = uploadMiddleware({ maxFiles: n });
  return { array: (field, max) => [m.array(field, max), decodeJsonFields], single: (field) => [m.single(field), decodeJsonFields] };
};

r.use('/auth', authRoutes);

// ---------------- Public website API (no auth, no ERP data) ----------------
r.get('/public/company', pub.companyInfo);
r.get('/public/services', pub.listServices);
r.get('/public/services/:slug', pub.getService);
r.get('/public/projects', pub.listProjects);
r.get('/public/projects/:id', pub.getProject);
r.get('/public/designs', pub.listDesigns);
r.get('/public/materials', pub.listMaterials);
r.get('/public/testimonials', pub.listTestimonials);
r.get('/public/files/:id', pub.publicFile);
// WhatsApp Cloud API webhook (signature-verified, raw body)
r.get('/webhooks/whatsapp', comms.webhookVerify);
r.post('/webhooks/whatsapp', comms.webhookReceive);
r.post('/public/enquiries', publicFormLimiter, uploadMiddleware({ maxFiles: 5, maxMb: 10 }).array('attachments', 5), pub.submitEnquiry);

// ---------------- Everything below requires authentication ----------------
r.use(authenticate);

// Team, roles, profile, audit
r.get('/team', can('team:view'), team.listMembers);
r.get('/team/options', crm.userOptions);
r.get('/team/:id', can('team:view'), team.getMember);
r.post('/team/invitations', can('team:create'), validate(team.schemas.invite), team.inviteMember);
r.delete('/team/invitations/:id', can('team:create'), team.revokeInvitation);
r.patch('/team/:id', can('team:edit'), validate(team.schemas.updateMember), team.updateMember);
r.patch('/team/:id/status', can('team:manage'), validate(team.schemas.status), team.setMemberStatus);
r.post('/team/:id/force-logout', can('team:manage'), team.forceLogoutMember);
r.get('/team/:id/sessions', can('team:manage'), team.memberSessions);
r.get('/roles/permissions', can('roles:view'), team.permissionCatalogue);
r.get('/roles', can('roles:view', 'team:view'), team.listRoles);
r.post('/roles', can('roles:manage'), validate(team.schemas.role), team.createRole);
r.put('/roles/:id', can('roles:manage'), validate(team.schemas.role), team.updateRole);
r.delete('/roles/:id', can('roles:manage'), team.deleteRole);
r.patch('/profile', validate(team.schemas.updateProfile), team.updateMyProfile);
r.get('/audit-logs', can('auditLogs:view'), team.listAuditLogs);

// Settings & public content
r.get('/settings', can('settings:view'), settings.getAllSettings);
r.put('/settings/:section', can('settings:manage'), settings.updateSection);
r.post('/settings/brand/:which', can('settings:manage'), upload(1).single('file'), settings.uploadBrandFile);
r.get('/public-content/services', can('publicContent:view'), settings.listServicesAdmin);
r.post('/public-content/services', can('publicContent:manage'), validate(settings.schemas.service), settings.createService);
r.put('/public-content/services/:id', can('publicContent:manage'), validate(settings.schemas.service), settings.updateService);
r.delete('/public-content/services/:id', can('publicContent:manage'), settings.deleteService);
r.get('/public-content/designs', can('publicContent:view'), settings.listPublicDesignsAdmin);
r.post('/public-content/designs', can('publicContent:manage'), validate(settings.schemas.publicDesign), settings.createPublicDesign);
r.put('/public-content/designs/:id', can('publicContent:manage'), validate(settings.schemas.publicDesign), settings.updatePublicDesign);
r.delete('/public-content/designs/:id', can('publicContent:manage'), settings.deletePublicDesign);
r.get('/public-content/testimonials', can('publicContent:view'), settings.listTestimonialsAdmin);
r.post('/public-content/testimonials', can('publicContent:manage'), validate(settings.schemas.testimonial), settings.createTestimonial);
r.put('/public-content/testimonials/:id', can('publicContent:manage'), validate(settings.schemas.testimonial), settings.updateTestimonial);
r.delete('/public-content/testimonials/:id', can('publicContent:manage'), settings.deleteTestimonial);

// Notifications & files
r.get('/notifications', settings.listNotifications);
r.post('/notifications/read-all', settings.markAllNotificationsRead);
r.post('/notifications/:id/read', settings.markNotificationRead);
r.get('/files/:id', settings.streamFile);

// Enquiries
r.get('/enquiries', can('enquiries:view'), crm.listEnquiries);
r.post('/enquiries', can('enquiries:create'), validate(crm.schemas.enquiryManual), crm.createEnquiry);
r.get('/enquiries/:id', can('enquiries:view'), crm.getEnquiry);
r.patch('/enquiries/:id', can('enquiries:edit'), validate(crm.schemas.enquiryUpdate), crm.updateEnquiry);
r.post('/enquiries/:id/notes', can('enquiries:edit'), validate(crm.schemas.enquiryNote), crm.addEnquiryNote);
r.post('/enquiries/:id/convert', can('customers:create'), validate(crm.schemas.convert), crm.convertEnquiry);

// Customers
r.get('/customers', can('customers:view'), crm.listCustomers);
r.get('/customers/options', can('customers:view', 'projects:view', 'invoices:view', 'estimates:view', 'payments:view'), crm.customerOptions);
r.get('/customers/duplicates', can('customers:view'), crm.checkDuplicates);
r.post('/customers', can('customers:create'), validate(crm.schemas.customer), crm.createCustomer);
r.get('/customers/:id', can('customers:view'), crm.getCustomer);
r.patch('/customers/:id', can('customers:edit'), validate(crm.schemas.customerUpdate), crm.updateCustomer);
r.post('/customers/:id/archive', can('customers:delete'), crm.archiveCustomer);

// Projects
r.get('/projects', can('projects:view'), proj.listProjects);
r.get('/projects/options', proj.projectOptions);
r.get('/projects/handover-defaults', can('projects:view'), proj.handoverDefaults);
r.post('/projects', can('projects:create'), validate(proj.schemas.create), proj.createProject);
r.get('/projects/:id', can('projects:view'), proj.getProject);
r.patch('/projects/:id', can('projects:edit'), validate(proj.schemas.update), proj.updateProject);
r.post('/projects/:id/archive', can('projects:delete'), proj.archiveProject);
r.put('/projects/:id/public-profile', can('publicContent:manage'), validate(proj.schemas.publicProfile), proj.updatePublicProfile);
r.get('/projects/:id/activity', can('projects:view'), proj.projectActivity);
r.get('/projects/:id/stages', can('projects:view'), proj.listStages);
r.post('/projects/:id/stages', can('projects:edit'), validate(proj.schemas.stage), proj.addStage);
r.put('/projects/:id/stages/reorder', can('projects:edit'), validate(proj.schemas.stageReorder), proj.reorderStages);
r.patch('/projects/:id/stages/:stageId', can('projects:edit', 'siteOps:edit'), validate(proj.schemas.stage.partial()), proj.updateStage);
r.delete('/projects/:id/stages/:stageId', can('projects:edit'), proj.deleteStage);
r.post('/projects/:id/stages/:stageId/request-completion', can('siteOps:create', 'projects:edit'), upload(10).array('photos', 10), proj.requestStageCompletion);
r.post('/projects/:id/stages/:stageId/decision', can('projects:approve', 'siteOps:approve'), validate(proj.schemas.decision), proj.decideStageCompletion);
r.get('/tasks', can('projects:view'), proj.listTasks);
r.get('/projects/:id/tasks', can('projects:view'), proj.listTasks);
r.post('/projects/:id/tasks', can('projects:edit', 'siteOps:edit'), validate(proj.schemas.task), proj.createTask);
r.patch('/projects/:id/tasks/:taskId', can('projects:edit', 'siteOps:edit'), validate(proj.schemas.task.partial()), proj.updateTask);
r.delete('/projects/:id/tasks/:taskId', can('projects:edit'), proj.deleteTask);
r.post('/projects/:id/tasks/:taskId/request-completion', can('siteOps:create', 'projects:view'), upload(10).array('photos', 10), proj.requestTaskCompletion);
r.post('/projects/:id/tasks/:taskId/decision', can('projects:approve', 'siteOps:approve'), validate(proj.schemas.decision), proj.decideTaskCompletion);
r.put('/projects/:id/handover', can('projects:edit'), validate(proj.schemas.handover), proj.updateHandover);

// Dashboard & search
r.get('/dashboard', can('dashboard:view'), ins.dashboard);
r.get('/search', ins.globalSearch);

// House design workspace & documents
r.get('/designs', can('designs:view'), design.listDesigns);
r.get('/designs/workspace/:projectId', can('designs:view'), design.projectWorkspace);
r.post('/designs', can('designs:create'), upload(10).array('files', 10), validate(design.schemas.create), design.createDesign);
r.get('/designs/:id', can('designs:view'), design.getDesign);
r.patch('/designs/:id', can('designs:edit'), validate(design.schemas.update), design.updateDesign);
r.post('/designs/:id/versions', can('designs:edit'), upload(10).array('files', 10), validate(design.schemas.version), design.addVersion);
r.post('/designs/:id/actions', can('designs:edit', 'designs:approve'), validate(design.schemas.action), design.designAction);
r.post('/designs/:id/customer-approval', can('designs:approve'), upload(1).single('document'), design.recordCustomerApproval);
r.post('/designs/:id/revision-requests', can('designs:view'), validate(design.schemas.revisionRequest), design.addRevisionRequest);
r.get('/documents', can('documents:view'), design.listDocuments);
r.post('/documents', can('documents:create'), upload(10).array('files', 10), validate(design.schemas.document), design.uploadDocuments);
r.delete('/documents/:id', can('documents:delete'), design.archiveDocument);

// Materials (catalogue · project planning · actual supply — not inventory)
r.get('/materials', can('materials:view'), mat.listMaterials);
r.get('/materials/options', can('materials:view', 'materialPlans:view', 'estimates:view', 'materialSupplies:view'), mat.materialOptions);
r.post('/materials', can('materials:create'), validate(mat.schemas.material), mat.createMaterial);
r.get('/materials/comparison', can('materialPlans:view'), mat.materialComparisonReport);
r.get('/materials/:id', can('materials:view'), mat.getMaterial);
r.patch('/materials/:id', can('materials:edit'), validate(mat.schemas.material.partial()), mat.updateMaterial);
r.post('/materials/:id/rate', can('materials:edit'), validate(mat.schemas.rate), mat.updateRate);
r.post('/materials/:id/image', can('materials:edit'), upload(1).single('image'), mat.uploadMaterialImage);
r.get('/suppliers', can('materials:view', 'materialSupplies:view'), mat.listSuppliers);
r.post('/suppliers', can('materials:create', 'materialSupplies:create'), validate(mat.schemas.supplier), mat.createSupplier);
r.patch('/suppliers/:id', can('materials:edit'), validate(mat.schemas.supplier.partial()), mat.updateSupplier);
r.get('/material-plans/:projectId', can('materialPlans:view'), mat.getProjectPlan);
r.post('/material-plans/:projectId/items', can('materialPlans:create'), validate(mat.schemas.planItems), mat.addPlanItems);
r.put('/material-plans/:projectId/status', can('materialPlans:approve'), mat.setPlanStatus);
r.patch('/material-plans/items/:itemId', can('materialPlans:edit'), validate(mat.schemas.planUpdate), mat.updatePlanItem);
r.delete('/material-plans/items/:itemId', can('materialPlans:delete'), mat.removePlanItem);
r.get('/material-supplies', can('materialSupplies:view'), mat.listSupplies);
r.post('/material-supplies', can('materialSupplies:create'), upload(5).array('documents', 5), mat.recordSupply);
r.get('/material-supplies/:id', can('materialSupplies:view'), mat.getSupply);
r.patch('/material-supplies/:id', can('materialSupplies:edit'), mat.updateSupplyMeta);

// Estimates
r.get('/estimates', can('estimates:view'), bill.listEstimates);
r.post('/estimates', can('estimates:create'), validate(bill.schemas.estimate), bill.createEstimate);
r.get('/estimates/:id', can('estimates:view'), bill.getEstimate);
r.get('/estimates/:id/pdf', can('estimates:view'), ins.estimatePdfRoute);
r.put('/estimates/:id', can('estimates:edit'), validate(bill.schemas.estimateRevise), bill.reviseEstimate);
r.post('/estimates/:id/status', can('estimates:edit'), validate(bill.schemas.estimateStatus), bill.setEstimateStatus);
r.post('/estimates/:id/duplicate', can('estimates:create'), bill.duplicateEstimate);
r.post('/estimates/:id/to-material-plan', can('materialPlans:create'), bill.estimateToMaterialPlan);
r.post('/estimates/:id/to-invoice', can('invoices:create'), validate(bill.schemas.estimateToInvoice), bill.estimateToInvoice);

// Invoices & credit notes
r.get('/invoices', can('invoices:view'), bill.listInvoices);
r.get('/invoices/unbilled-supplies', can('invoices:create'), bill.unbilledSupplies);
r.get('/invoices/billable-additional-work', can('invoices:create'), bill.billableAdditionalWork);
r.post('/invoices', can('invoices:create'), validate(bill.schemas.invoice), bill.createInvoice);
r.get('/invoices/:id', can('invoices:view'), bill.getInvoice);
r.get('/invoices/:id/pdf', can('invoices:view'), ins.invoicePdfRoute);
r.put('/invoices/:id', can('invoices:edit'), validate(bill.schemas.invoice.partial()), bill.updateDraftInvoice);
r.delete('/invoices/:id', can('invoices:delete'), bill.deleteDraftInvoice);
r.post('/invoices/:id/issue', can('invoices:approve'), bill.issueInvoice);
r.post('/invoices/:id/cancel', can('invoices:approve'), validate(bill.schemas.cancel), bill.cancelInvoice);
r.post('/invoices/:id/credit-notes', can('invoices:approve'), validate(bill.schemas.creditNote), bill.createCreditNote);
r.post('/invoices/:id/acknowledge', can('invoices:edit'), validate(bill.schemas.acknowledge), bill.acknowledgeInvoice);

// Payments, receipts & ledger
r.get('/payments', can('payments:view'), pay.listPayments);
r.post('/payments', can('payments:create'), upload(5).array('attachments', 5), pay.recordPayment);
r.get('/payments/:id', can('payments:view'), pay.getPayment);
r.get('/payments/:id/receipt', can('payments:view'), ins.receiptPdfRoute);
r.post('/payments/:id/allocate', can('payments:edit'), validate(pay.schemas.allocate), pay.allocatePayment);
r.post('/payments/:id/void', can('payments:approve'), validate(pay.schemas.void), pay.voidPayment);
r.get('/ledger', can('ledger:view'), pay.ledgerOverview);
r.get('/ledger/:customerId', can('ledger:view'), pay.customerLedger);
r.get('/ledger/:customerId/pdf', can('ledger:view'), ins.ledgerPdfRoute);
r.post('/ledger/adjustments', can('ledger:manage'), validate(pay.schemas.adjustment), pay.createAdjustment);

// Expenses
r.get('/expenses', can('expenses:view'), ops.listExpenses);
r.post('/expenses', can('expenses:create'), upload(5).array('receipts', 5), ops.createExpense);
r.get('/expenses/:id', can('expenses:view'), ops.getExpense);
r.patch('/expenses/:id', can('expenses:edit'), upload(5).array('receipts', 5), ops.updateExpense);
r.post('/expenses/:id/decision', can('expenses:approve'), validate(ops.schemas.expenseDecision), ops.decideExpense);

// Labour & attendance
r.get('/labour', can('labour:view'), ops.listLabour);
r.post('/labour', can('labour:create'), validate(ops.schemas.labour), ops.createLabour);
r.patch('/labour/:id', can('labour:edit'), validate(ops.schemas.labour.partial()), ops.updateLabour);
r.get('/attendance', can('labour:view'), ops.getAttendance);
r.post('/attendance', can('labour:create'), validate(ops.schemas.attendance), ops.saveAttendance);
r.get('/labour-wages', can('labour:view'), ops.wageSummary);
r.get('/labour-payments', can('labour:view'), ops.listLabourPayments);
r.post('/labour-payments', can('labour:approve'), validate(ops.schemas.labourPayment), ops.recordLabourPayment);

// Site operations
r.get('/site/reports', can('siteOps:view'), ops.listDprs);
r.post('/site/reports', can('siteOps:create'), upload(15).array('photos', 15), ops.createDpr);
r.get('/site/reports/:id', can('siteOps:view'), ops.getDpr);
r.get('/site/reports/:id/pdf', can('siteOps:view'), ins.dprPdfRoute);
r.patch('/site/reports/:id', can('siteOps:edit', 'siteOps:create'), upload(15).array('photos', 15), ops.updateDpr);
r.post('/site/reports/:id/review', can('siteOps:approve'), validate(ops.schemas.dprReview), ops.reviewDpr);
r.get('/site/visits', can('siteOps:view'), ops.listVisits);
r.post('/site/visits', can('siteOps:create'), validate(ops.schemas.visit), ops.createVisit);
r.get('/site/visits/:id', can('siteOps:view'), ops.getVisit);
r.patch('/site/visits/:id', can('siteOps:edit'), upload(15).array('photos', 15), ops.updateVisit);
r.get('/site/issues', can('siteOps:view'), ops.listIssues);
r.post('/site/issues', can('siteOps:create'), upload(5).array('attachments', 5), ops.createIssue);
r.patch('/site/issues/:id', can('siteOps:edit'), validate(ops.schemas.issueUpdate), ops.updateIssue);
r.get('/site/delays', can('siteOps:view'), ops.listDelays);
r.post('/site/delays', can('siteOps:create'), validate(ops.schemas.delay), ops.createDelay);
r.patch('/site/delays/:id', can('siteOps:edit'), validate(ops.schemas.delay.partial()), ops.updateDelay);
r.get('/site/change-requests', can('siteOps:view'), ops.listAdditionalWork);
r.post('/site/change-requests', can('siteOps:create'), validate(ops.schemas.additionalWork), ops.createAdditionalWork);
r.post('/site/change-requests/:id/actions', can('siteOps:edit'), validate(ops.schemas.additionalWorkUpdate), ops.updateAdditionalWork);

// Communication & WhatsApp
r.get('/communications/integrations', can('communications:view'), comms.integrationState);
r.get('/communications', can('communications:view'), comms.listLogs);
r.post('/communications', can('communications:create'), validate(comms.schemas.log), comms.createLog);
r.get('/communications/preview', can('communications:create'), comms.previewShare);
r.post('/communications/send', can('communications:create'), validate(comms.schemas.send), comms.sendDocument);
r.post('/communications/:id/retry', can('communications:manage'), comms.retryMessage);
r.get('/communications/whatsapp', can('communications:view'), comms.whatsappLogs);
r.get('/communications/templates', can('communications:view'), comms.listTemplates);
r.post('/communications/templates', can('communications:manage'), validate(comms.schemas.template), comms.createTemplate);
r.put('/communications/templates/:id', can('communications:manage'), validate(comms.schemas.template), comms.updateTemplate);

// Reports
r.get('/reports/project-financials', can('reports:financial'), ins.reportProjectFinancial);
r.get('/reports/revenue', can('reports:financial'), ins.reportRevenue);
r.get('/reports/expenses', can('reports:financial'), ins.reportExpenses);
r.get('/reports/collections', can('reports:financial'), ins.reportCollections);
r.get('/reports/customers', can('reports:view'), ins.reportCustomers);
r.get('/reports/profitability', can('reports:profitability'), ins.reportProfitability);
r.get('/reports/site-activity', can('reports:view'), ins.reportSiteActivity);
r.get('/reports/material-comparison', can('reports:view', 'materialPlans:view'), mat.materialComparisonReport);

// Backup & export centre
r.get('/backups', can('backups:view'), ins.exportCentre);
r.get('/backups/export/:dataset', can('backups:view'), ins.exportDataset);
r.post('/backups', can('backups:manage'), ins.createBackup);
r.post('/backups/validate', can('backups:manage'), upload(1).single('file'), ins.validateBackup);

export { requireOwner };
export default r;
