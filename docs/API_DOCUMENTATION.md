# API Documentation

> Route tables are generated from the Express routers by `node scripts/gen-api-docs.mjs`. 218 endpoints.

## Conventions

- **Base URL:** `/api/v1`. Browsers always call relative URLs; dev servers proxy `/api` to the API (port 4000).
- **Envelope:** success `{ "success": true, "data": …, "meta"?: { page, limit, total } }`; error `{ "success": false, "error": { "message", "code", "details"? } }`.
- **Auth:** HTTP-only cookies — `acw_at` (JWT access, 15 min) and `acw_rt` (opaque refresh, 7 days, path `/api/v1/auth`, rotated on use; reuse revokes all sessions). No tokens in JS-readable storage.
- **CSRF:** double-submit. `GET /auth/csrf` sets a readable `acw_csrf` cookie; send its value as `X-CSRF-Token` on every non-GET request. `/public/*` and `/webhooks/*` are exempt.
- **Access column:** `public` (no login), `session` (any signed-in user), `owner`, or the permission(s) required (`module:action`; any one listed is sufficient). Project-scoped roles (Site Supervisor, Employee, Designer) are additionally limited to assigned projects inside the controllers.
- **Money:** request bodies accept rupee strings/numbers (`"1250.50"`); responses return integer **paise**. Quantities return as milli-units (`*Milli`), percentages as basis points (`*Bp`).
- **Lists:** `?page=&limit=&search=&sort=` plus module filters. Many reports accept `?format=csv`; PDF routes accept `?download=1`.
- **Idempotency:** `POST /payments` honours an `Idempotency-Key` header; a replay returns the original payment with `idempotentReplay: true`.
- **Uploads:** `multipart/form-data`; file type is verified by content sniffing (images, PDF, office docs, DWG where allowed), size-limited, stored privately (local disk in dev, S3/R2 in production) and served only through permission-checked routes.

## Common error codes

`VALIDATION_ERROR` (422), `UNAUTHENTICATED` / `SESSION_EXPIRED` / `SESSION_REVOKED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` / `POSSIBLE_DUPLICATE` / `ALREADY_CONVERTED` / `ALREADY_BILLED` / `HAS_PAYMENTS` (409), `ACCOUNT_LOCKED` (423), `INVALID_TRANSITION` / `IMMUTABLE` / `NOT_APPROVED` (400), `OVER_ALLOCATION` (422), `CSRF_FAILED` (403), `NOT_CONFIGURED` (integration credentials missing), rate limits (429).


## Authentication

| Method | Path | Access | Handler |
|---|---|---|---|
| POST | `/api/v1/auth/logout` | session (optional) | logout |
| GET | `/api/v1/auth/csrf` | public | csrf |
| GET | `/api/v1/auth/config` | public | authConfig |
| POST | `/api/v1/auth/login` | public | login |
| POST | `/api/v1/auth/google` | public | googleLogin |
| POST | `/api/v1/auth/refresh` | public | refresh |
| POST | `/api/v1/auth/forgot-password` | public | forgotPassword |
| POST | `/api/v1/auth/reset-password` | public | resetPassword |
| GET | `/api/v1/auth/invitations/:token` | public | getInvitation |
| POST | `/api/v1/auth/invitations/accept` | public | acceptInvitation |
| GET | `/api/v1/auth/me` | session | me |
| POST | `/api/v1/auth/change-password` | session | changePassword |
| GET | `/api/v1/auth/sessions` | session | listSessions |
| DELETE | `/api/v1/auth/sessions/:id` | session | revokeSession |
| POST | `/api/v1/auth/sessions/revoke-others` | session | revokeOtherSessions |

## Public website API

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/public/company` | public | companyInfo |
| GET | `/api/v1/public/services` | public | listServices |
| GET | `/api/v1/public/services/:slug` | public | getService |
| GET | `/api/v1/public/projects` | public | listProjects |
| GET | `/api/v1/public/projects/:id` | public | getProject |
| GET | `/api/v1/public/designs` | public | listDesigns |
| GET | `/api/v1/public/materials` | public | listMaterials |
| GET | `/api/v1/public/testimonials` | public | listTestimonials |
| GET | `/api/v1/public/files/:id` | public | publicFile |

## WhatsApp Cloud API webhook

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/webhooks/whatsapp` | public | webhookVerify |
| POST | `/api/v1/webhooks/whatsapp` | public | webhookReceive |
| POST | `/api/v1/public/enquiries` | public | submitEnquiry |

## Team, roles, profile, audit

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/team` | team:view | listMembers |
| GET | `/api/v1/team/options` | session | userOptions |
| GET | `/api/v1/team/:id` | team:view | getMember |
| POST | `/api/v1/team/invitations` | team:create | inviteMember |
| DELETE | `/api/v1/team/invitations/:id` | team:create | revokeInvitation |
| PATCH | `/api/v1/team/:id` | team:edit | updateMember |
| PATCH | `/api/v1/team/:id/status` | team:manage | setMemberStatus |
| POST | `/api/v1/team/:id/force-logout` | team:manage | forceLogoutMember |
| GET | `/api/v1/team/:id/sessions` | team:manage | memberSessions |
| GET | `/api/v1/roles/permissions` | roles:view | permissionCatalogue |
| GET | `/api/v1/roles` | roles:view or team:view | listRoles |
| POST | `/api/v1/roles` | roles:manage | createRole |
| PUT | `/api/v1/roles/:id` | roles:manage | updateRole |
| DELETE | `/api/v1/roles/:id` | roles:manage | deleteRole |
| PATCH | `/api/v1/profile` | session | updateMyProfile |
| GET | `/api/v1/audit-logs` | auditLogs:view | listAuditLogs |

## Settings & public content

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/settings` | settings:view | getAllSettings |
| PUT | `/api/v1/settings/:section` | settings:manage | updateSection |
| POST | `/api/v1/settings/brand/:which` | settings:manage | uploadBrandFile |
| GET | `/api/v1/public-content/services` | publicContent:view | listServicesAdmin |
| POST | `/api/v1/public-content/services` | publicContent:manage | createService |
| PUT | `/api/v1/public-content/services/:id` | publicContent:manage | updateService |
| DELETE | `/api/v1/public-content/services/:id` | publicContent:manage | deleteService |
| GET | `/api/v1/public-content/designs` | publicContent:view | listPublicDesignsAdmin |
| POST | `/api/v1/public-content/designs` | publicContent:manage | createPublicDesign |
| PUT | `/api/v1/public-content/designs/:id` | publicContent:manage | updatePublicDesign |
| DELETE | `/api/v1/public-content/designs/:id` | publicContent:manage | deletePublicDesign |
| GET | `/api/v1/public-content/testimonials` | publicContent:view | listTestimonialsAdmin |
| POST | `/api/v1/public-content/testimonials` | publicContent:manage | createTestimonial |
| PUT | `/api/v1/public-content/testimonials/:id` | publicContent:manage | updateTestimonial |
| DELETE | `/api/v1/public-content/testimonials/:id` | publicContent:manage | deleteTestimonial |

## Notifications & files

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/notifications` | session | listNotifications |
| POST | `/api/v1/notifications/read-all` | session | markAllNotificationsRead |
| POST | `/api/v1/notifications/:id/read` | session | markNotificationRead |
| GET | `/api/v1/files/:id` | session | streamFile |

## Enquiries

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/enquiries` | enquiries:view | listEnquiries |
| POST | `/api/v1/enquiries` | enquiries:create | createEnquiry |
| GET | `/api/v1/enquiries/:id` | enquiries:view | getEnquiry |
| PATCH | `/api/v1/enquiries/:id` | enquiries:edit | updateEnquiry |
| POST | `/api/v1/enquiries/:id/notes` | enquiries:edit | addEnquiryNote |
| POST | `/api/v1/enquiries/:id/convert` | customers:create | convertEnquiry |

## Customers

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/customers` | customers:view | listCustomers |
| GET | `/api/v1/customers/options` | customers:view or projects:view or invoices:view or estimates:view or payments:view | customerOptions |
| GET | `/api/v1/customers/duplicates` | customers:view | checkDuplicates |
| POST | `/api/v1/customers` | customers:create | createCustomer |
| GET | `/api/v1/customers/:id` | customers:view | getCustomer |
| PATCH | `/api/v1/customers/:id` | customers:edit | updateCustomer |
| POST | `/api/v1/customers/:id/archive` | customers:delete | archiveCustomer |

## Projects

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/projects` | projects:view | listProjects |
| GET | `/api/v1/projects/options` | session | projectOptions |
| GET | `/api/v1/projects/handover-defaults` | projects:view | handoverDefaults |
| POST | `/api/v1/projects` | projects:create | createProject |
| GET | `/api/v1/projects/:id` | projects:view | getProject |
| PATCH | `/api/v1/projects/:id` | projects:edit | updateProject |
| POST | `/api/v1/projects/:id/archive` | projects:delete | archiveProject |
| PUT | `/api/v1/projects/:id/public-profile` | publicContent:manage | updatePublicProfile |
| GET | `/api/v1/projects/:id/activity` | projects:view | projectActivity |
| GET | `/api/v1/projects/:id/stages` | projects:view | listStages |
| POST | `/api/v1/projects/:id/stages` | projects:edit | addStage |
| PUT | `/api/v1/projects/:id/stages/reorder` | projects:edit | reorderStages |
| PATCH | `/api/v1/projects/:id/stages/:stageId` | projects:edit or siteOps:edit | updateStage |
| DELETE | `/api/v1/projects/:id/stages/:stageId` | projects:edit | deleteStage |
| POST | `/api/v1/projects/:id/stages/:stageId/request-completion` | siteOps:create or projects:edit | requestStageCompletion |
| POST | `/api/v1/projects/:id/stages/:stageId/decision` | projects:approve or siteOps:approve | decideStageCompletion |
| GET | `/api/v1/tasks` | projects:view | listTasks |
| GET | `/api/v1/projects/:id/tasks` | projects:view | listTasks |
| POST | `/api/v1/projects/:id/tasks` | projects:edit or siteOps:edit | createTask |
| PATCH | `/api/v1/projects/:id/tasks/:taskId` | projects:edit or siteOps:edit | updateTask |
| DELETE | `/api/v1/projects/:id/tasks/:taskId` | projects:edit | deleteTask |
| POST | `/api/v1/projects/:id/tasks/:taskId/request-completion` | siteOps:create or projects:view | requestTaskCompletion |
| POST | `/api/v1/projects/:id/tasks/:taskId/decision` | projects:approve or siteOps:approve | decideTaskCompletion |
| PUT | `/api/v1/projects/:id/handover` | projects:edit | updateHandover |

## Dashboard & search

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/dashboard` | dashboard:view | dashboard |
| GET | `/api/v1/search` | session | globalSearch |

## House design workspace & documents

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/designs` | designs:view | listDesigns |
| GET | `/api/v1/designs/workspace/:projectId` | designs:view | projectWorkspace |
| POST | `/api/v1/designs` | designs:create | createDesign |
| GET | `/api/v1/designs/:id` | designs:view | getDesign |
| PATCH | `/api/v1/designs/:id` | designs:edit | updateDesign |
| POST | `/api/v1/designs/:id/versions` | designs:edit | addVersion |
| POST | `/api/v1/designs/:id/actions` | designs:edit or designs:approve | designAction |
| POST | `/api/v1/designs/:id/customer-approval` | designs:approve | recordCustomerApproval |
| POST | `/api/v1/designs/:id/revision-requests` | designs:view | addRevisionRequest |
| GET | `/api/v1/documents` | documents:view | listDocuments |
| POST | `/api/v1/documents` | documents:create | uploadDocuments |
| DELETE | `/api/v1/documents/:id` | documents:delete | archiveDocument |

## Materials

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/materials` | materials:view | listMaterials |
| GET | `/api/v1/materials/options` | materials:view or materialPlans:view or estimates:view or materialSupplies:view | materialOptions |
| POST | `/api/v1/materials` | materials:create | createMaterial |
| GET | `/api/v1/materials/comparison` | materialPlans:view | materialComparisonReport |
| GET | `/api/v1/materials/:id` | materials:view | getMaterial |
| PATCH | `/api/v1/materials/:id` | materials:edit | updateMaterial |
| POST | `/api/v1/materials/:id/rate` | materials:edit | updateRate |
| POST | `/api/v1/materials/:id/image` | materials:edit | uploadMaterialImage |
| GET | `/api/v1/suppliers` | materials:view or materialSupplies:view | listSuppliers |
| POST | `/api/v1/suppliers` | materials:create or materialSupplies:create | createSupplier |
| PATCH | `/api/v1/suppliers/:id` | materials:edit | updateSupplier |
| GET | `/api/v1/material-plans/:projectId` | materialPlans:view | getProjectPlan |
| POST | `/api/v1/material-plans/:projectId/items` | materialPlans:create | addPlanItems |
| PUT | `/api/v1/material-plans/:projectId/status` | materialPlans:approve | setPlanStatus |
| PATCH | `/api/v1/material-plans/items/:itemId` | materialPlans:edit | updatePlanItem |
| DELETE | `/api/v1/material-plans/items/:itemId` | materialPlans:delete | removePlanItem |
| GET | `/api/v1/material-supplies` | materialSupplies:view | listSupplies |
| POST | `/api/v1/material-supplies` | materialSupplies:create | recordSupply |
| GET | `/api/v1/material-supplies/:id` | materialSupplies:view | getSupply |
| PATCH | `/api/v1/material-supplies/:id` | materialSupplies:edit | updateSupplyMeta |

## Estimates

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/estimates` | estimates:view | listEstimates |
| POST | `/api/v1/estimates` | estimates:create | createEstimate |
| GET | `/api/v1/estimates/:id` | estimates:view | getEstimate |
| GET | `/api/v1/estimates/:id/pdf` | estimates:view | estimatePdfRoute |
| PUT | `/api/v1/estimates/:id` | estimates:edit | reviseEstimate |
| POST | `/api/v1/estimates/:id/status` | estimates:edit | setEstimateStatus |
| POST | `/api/v1/estimates/:id/duplicate` | estimates:create | duplicateEstimate |
| POST | `/api/v1/estimates/:id/to-material-plan` | materialPlans:create | estimateToMaterialPlan |
| POST | `/api/v1/estimates/:id/to-invoice` | invoices:create | estimateToInvoice |

## Invoices & credit notes

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/invoices` | invoices:view | listInvoices |
| GET | `/api/v1/invoices/unbilled-supplies` | invoices:create | unbilledSupplies |
| GET | `/api/v1/invoices/billable-additional-work` | invoices:create | billableAdditionalWork |
| POST | `/api/v1/invoices` | invoices:create | createInvoice |
| GET | `/api/v1/invoices/:id` | invoices:view | getInvoice |
| GET | `/api/v1/invoices/:id/pdf` | invoices:view | invoicePdfRoute |
| PUT | `/api/v1/invoices/:id` | invoices:edit | updateDraftInvoice |
| DELETE | `/api/v1/invoices/:id` | invoices:delete | deleteDraftInvoice |
| POST | `/api/v1/invoices/:id/issue` | invoices:approve | issueInvoice |
| POST | `/api/v1/invoices/:id/cancel` | invoices:approve | cancelInvoice |
| POST | `/api/v1/invoices/:id/credit-notes` | invoices:approve | createCreditNote |
| POST | `/api/v1/invoices/:id/acknowledge` | invoices:edit | acknowledgeInvoice |

## Payments, receipts & ledger

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/payments` | payments:view | listPayments |
| POST | `/api/v1/payments` | payments:create | recordPayment |
| GET | `/api/v1/payments/:id` | payments:view | getPayment |
| GET | `/api/v1/payments/:id/receipt` | payments:view | receiptPdfRoute |
| POST | `/api/v1/payments/:id/allocate` | payments:edit | allocatePayment |
| POST | `/api/v1/payments/:id/void` | payments:approve | voidPayment |
| GET | `/api/v1/ledger` | ledger:view | ledgerOverview |
| GET | `/api/v1/ledger/:customerId` | ledger:view | customerLedger |
| GET | `/api/v1/ledger/:customerId/pdf` | ledger:view | ledgerPdfRoute |
| POST | `/api/v1/ledger/adjustments` | ledger:manage | createAdjustment |

## Expenses

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/expenses` | expenses:view | listExpenses |
| POST | `/api/v1/expenses` | expenses:create | createExpense |
| GET | `/api/v1/expenses/:id` | expenses:view | getExpense |
| PATCH | `/api/v1/expenses/:id` | expenses:edit | updateExpense |
| POST | `/api/v1/expenses/:id/decision` | expenses:approve | decideExpense |

## Labour & attendance

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/labour` | labour:view | listLabour |
| POST | `/api/v1/labour` | labour:create | createLabour |
| PATCH | `/api/v1/labour/:id` | labour:edit | updateLabour |
| GET | `/api/v1/attendance` | labour:view | getAttendance |
| POST | `/api/v1/attendance` | labour:create | saveAttendance |
| GET | `/api/v1/labour-wages` | labour:view | wageSummary |
| GET | `/api/v1/labour-payments` | labour:view | listLabourPayments |
| POST | `/api/v1/labour-payments` | labour:approve | recordLabourPayment |

## Site operations

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/site/reports` | siteOps:view | listDprs |
| POST | `/api/v1/site/reports` | siteOps:create | createDpr |
| GET | `/api/v1/site/reports/:id` | siteOps:view | getDpr |
| GET | `/api/v1/site/reports/:id/pdf` | siteOps:view | dprPdfRoute |
| PATCH | `/api/v1/site/reports/:id` | siteOps:edit or siteOps:create | updateDpr |
| POST | `/api/v1/site/reports/:id/review` | siteOps:approve | reviewDpr |
| GET | `/api/v1/site/visits` | siteOps:view | listVisits |
| POST | `/api/v1/site/visits` | siteOps:create | createVisit |
| GET | `/api/v1/site/visits/:id` | siteOps:view | getVisit |
| PATCH | `/api/v1/site/visits/:id` | siteOps:edit | updateVisit |
| GET | `/api/v1/site/issues` | siteOps:view | listIssues |
| POST | `/api/v1/site/issues` | siteOps:create | createIssue |
| PATCH | `/api/v1/site/issues/:id` | siteOps:edit | updateIssue |
| GET | `/api/v1/site/delays` | siteOps:view | listDelays |
| POST | `/api/v1/site/delays` | siteOps:create | createDelay |
| PATCH | `/api/v1/site/delays/:id` | siteOps:edit | updateDelay |
| GET | `/api/v1/site/change-requests` | siteOps:view | listAdditionalWork |
| POST | `/api/v1/site/change-requests` | siteOps:create | createAdditionalWork |
| POST | `/api/v1/site/change-requests/:id/actions` | siteOps:edit | updateAdditionalWork |

## Communication & WhatsApp

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/communications/integrations` | communications:view | integrationState |
| GET | `/api/v1/communications` | communications:view | listLogs |
| POST | `/api/v1/communications` | communications:create | createLog |
| GET | `/api/v1/communications/preview` | communications:create | previewShare |
| POST | `/api/v1/communications/send` | communications:create | sendDocument |
| POST | `/api/v1/communications/:id/retry` | communications:manage | retryMessage |
| GET | `/api/v1/communications/whatsapp` | communications:view | whatsappLogs |
| GET | `/api/v1/communications/templates` | communications:view | listTemplates |
| POST | `/api/v1/communications/templates` | communications:manage | createTemplate |
| PUT | `/api/v1/communications/templates/:id` | communications:manage | updateTemplate |

## Reports

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/reports/project-financials` | reports:financial | reportProjectFinancial |
| GET | `/api/v1/reports/revenue` | reports:financial | reportRevenue |
| GET | `/api/v1/reports/expenses` | reports:financial | reportExpenses |
| GET | `/api/v1/reports/collections` | reports:financial | reportCollections |
| GET | `/api/v1/reports/customers` | reports:view | reportCustomers |
| GET | `/api/v1/reports/profitability` | reports:profitability | reportProfitability |
| GET | `/api/v1/reports/site-activity` | reports:view | reportSiteActivity |
| GET | `/api/v1/reports/material-comparison` | reports:view or materialPlans:view | materialComparisonReport |

## Backup & export centre

| Method | Path | Access | Handler |
|---|---|---|---|
| GET | `/api/v1/backups` | backups:view | exportCentre |
| GET | `/api/v1/backups/export/:dataset` | backups:view | exportDataset |
| POST | `/api/v1/backups` | backups:manage | createBackup |
| POST | `/api/v1/backups/validate` | backups:manage | validateBackup |
