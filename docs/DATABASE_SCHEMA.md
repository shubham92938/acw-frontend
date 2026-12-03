# Database Schema

> Generated from the Mongoose models by `npm run docs:schema -w @acw/backend`.

## Principles

- **MongoDB + Mongoose**, strict schemas, timestamps on every collection. Multi-document financial operations (invoice issue, payment allocation/void, credit notes, labour payments, supply billing) run inside **transactions** (`withTransaction`), so production MongoDB must be a replica set (Atlas or self-hosted `rs0`).
- **Money** is stored as integer **paise** (`Number`, always whole). Rupee inputs are converted with half-up rounding using BigInt maths in `utils/money.js`. Quantities are stored in **milli-units** (`*Milli`, e.g. 12.5 bags → 12500) and percentages in **basis points** (`*Bp`, 18% → 1800).
- **Snapshots:** estimates, invoices, plans and payments copy the customer/material/company details and rates that applied at the time, so later catalogue or profile edits never change historical documents.
- **Immutability:** issued invoices, credit notes, receipts and approved design versions are never edited; corrections are made through credit notes, voids (with reason and reversal entries) or new versions.
- **Numbering:** human-readable numbers (`MAT-INV-2026-001`, `RCP-2026-0001`, `ENQ-2026-0001` …) come from the atomic `Counter` collection; drafts never consume a number.
- **No inventory:** materials are a rate catalogue + project plan + actual site supply. There are no stock, warehouse, reorder, valuation or transfer collections.
- **Audit:** sensitive actions write `AuditLog` entries (actor, action, entity, before/after summary, IP hash).
- **Secrets:** password hashes (`select: false`), refresh-token hashes, reset/invite token hashes — never returned by the API or included in exports/backups.


## Collections (42)

- [AdditionalWorkRequest](#additionalworkrequest) — `additionalworkrequests`
- [AuditLog](#auditlog) — `auditlogs`
- [BackupRecord](#backuprecord) — `backuprecords`
- [CommunicationLog](#communicationlog) — `communicationlogs`
- [CompanySetting](#companysetting) — `companysettings`
- [Counter](#counter) — `counters`
- [CreditNote](#creditnote) — `creditnotes`
- [Customer](#customer) — `customers`
- [DailyWorkRegister](#dailyworkregister) — `dailyworkregisters`
- [DelayRecord](#delayrecord) — `delayrecords`
- [Design](#design) — `designs`
- [Enquiry](#enquiry) — `enquiries`
- [Estimate](#estimate) — `estimates`
- [Expense](#expense) — `expenses`
- [FileMetadata](#filemetadata) — `filemetadatas`
- [Invitation](#invitation) — `invitations`
- [Invoice](#invoice) — `invoices`
- [Labour](#labour) — `labour`
- [LabourAttendance](#labourattendance) — `labourattendances`
- [LabourPayment](#labourpayment) — `labourpayments`
- [LedgerAdjustment](#ledgeradjustment) — `ledgeradjustments`
- [Material](#material) — `materials`
- [MaterialSupply](#materialsupply) — `materialsupplies`
- [MessageTemplate](#messagetemplate) — `messagetemplates`
- [Notification](#notification) — `notifications`
- [PasswordResetToken](#passwordresettoken) — `passwordresettokens`
- [Payment](#payment) — `payments`
- [Project](#project) — `projects`
- [ProjectActivity](#projectactivity) — `projectactivities`
- [ProjectMaterialPlan](#projectmaterialplan) — `projectmaterialplans`
- [ProjectStage](#projectstage) — `projectstages`
- [PublicDesign](#publicdesign) — `publicdesigns`
- [PublicService](#publicservice) — `publicservices`
- [Role](#role) — `roles`
- [Session](#session) — `sessions`
- [SiteIssue](#siteissue) — `siteissues`
- [SiteVisit](#sitevisit) — `sitevisits`
- [Supplier](#supplier) — `suppliers`
- [Testimonial](#testimonial) — `testimonials`
- [User](#user) — `users`
- [WhatsAppMessage](#whatsappmessage) — `whatsappmessages`
- [WorkAssignment](#workassignment) — `workassignments`

## AdditionalWorkRequest

Collection `additionalworkrequests`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `project` | ObjectId | required; indexed; → Project |
| `title` | String | required |
| `originalScope` | String |  |
| `requestedWork` | String | required |
| `requestedBy` | String | enum: customer, acw, site; default: "customer" |
| `estimatedCost` | Number | default: 0 |
| `revisedEstimate` | ObjectId | → Estimate |
| `status` | String | indexed; enum: requested, estimated, customer_approved, customer_rejected, in_progress, completed, cancelled; default: "requested" |
| `customerApproval.approved` | Boolean |  |
| `customerApproval.approverName` | String |  |
| `customerApproval.method` | String | enum: in_person, whatsapp, email, phone, signed_document, other |
| `customerApproval.date` | Date |  |
| `customerApproval.note` | String |  |
| `customerApproval.document` | ObjectId | → FileMetadata |
| `customerApproval.recordedBy` | ObjectId | → User |
| `completedAt` | Date |  |
| `invoice` | ObjectId | → Invoice |
| `history` | Array (subdocs) |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"project":1}`, `{"status":1}`

## AuditLog

Collection `auditlogs`

| Field | Type | Notes |
|---|---|---|
| `actor` | ObjectId | indexed; → User |
| `actorName` | String |  |
| `actorRole` | String |  |
| `action` | String | required; indexed |
| `module` | String | indexed |
| `entityType` | String |  |
| `entityId` | ObjectId | indexed |
| `summary` | String |  |
| `changes` | Mixed |  |
| `ip` | String |  |
| `userAgent` | String |  |
| `success` | Boolean | default: true |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |

Indexes: `{"actor":1}`, `{"action":1}`, `{"module":1}`, `{"entityId":1}`, `{"createdAt":-1}`

## BackupRecord

Collection `backuprecords`

| Field | Type | Notes |
|---|---|---|
| `type` | String | required; enum: backup, export, restore |
| `scope` | Array |  |
| `file` | ObjectId | → FileMetadata |
| `documentCounts` | Mixed |  |
| `size` | Number |  |
| `status` | String | enum: completed, failed; default: "completed" |
| `error` | String |  |
| `note` | String |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

## CommunicationLog

Collection `communicationlogs`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `customer` | ObjectId | indexed; → Customer |
| `project` | ObjectId | indexed; → Project |
| `channel` | String | required; indexed; enum: call, whatsapp, email, sms, meeting, note |
| `direction` | String | enum: outbound, inbound, internal; default: "outbound" |
| `purpose` | String | enum: quotation, invoice, receipt, site_report, project_update, reminder, general, design; default: "general" |
| `subject` | String |  |
| `body` | String |  |
| `recipient` | String |  |
| `document.type` | String |  |
| `document.id` | ObjectId |  |
| `document.number` | String |  |
| `document.file` | ObjectId | → FileMetadata |
| `template` | ObjectId | → MessageTemplate |
| `status` | String | indexed; enum: logged, queued, sent, delivered, read, failed, not_configured; default: "logged" |
| `error` | String |  |
| `callDurationMinutes` | Number |  |
| `followUpDate` | Date |  |
| `sentBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"customer":1}`, `{"project":1}`, `{"channel":1}`, `{"status":1}`, `{"createdAt":-1}`

## CompanySetting

Collection `companysettings`

| Field | Type | Notes |
|---|---|---|
| `key` | String | unique; default: "default" |
| `company.displayName` | String | default: "ACW — Ajay Construction Works" |
| `company.shortName` | String | default: "ACW" |
| `company.legalName` | String | default: "Ajay Construction Works" |
| `company.tagline` | String | default: "Design · Construction · Materials" |
| `company.principal` | String |  |
| `company.phone` | String |  |
| `company.alternatePhone` | String |  |
| `company.whatsapp` | String |  |
| `company.email` | String |  |
| `company.website` | String |  |
| `company.address.line1` | String |  |
| `company.address.city` | String |  |
| `company.address.state` | String |  |
| `company.address.pincode` | String |  |
| `company.businessHours` | String |  |
| `company.serviceAreas` | String |  |
| `company.mapEmbedUrl` | String |  |
| `company.gstin` | String |  |
| `company.pan` | String |  |
| `company.registrationNumber` | String |  |
| `company.logoFile` | ObjectId | → FileMetadata |
| `company.signatureFile` | ObjectId | → FileMetadata |
| `company.yearEstablished` | Number |  |
| `publicSite.portfolioMode` | String | enum: approved_only, hidden; default: "approved_only" |
| `publicSite.showIndicativePrices` | Boolean | default: true |
| `publicSite.aboutIntro` | String |  |
| `publicSite.philosophy` | String |  |
| `publicSite.socialLinks.facebook` | String |  |
| `publicSite.socialLinks.instagram` | String |  |
| `publicSite.socialLinks.youtube` | String |  |
| `publicSite.socialLinks.linkedin` | String |  |
| `tax.gstEnabled` | Boolean | default: true |
| `tax.defaultTaxBp` | Number | default: 1800 |
| `tax.materialTaxBp` | Number | default: 0 |
| `tax.labourTaxBp` | Number | default: 0 |
| `tax.designTaxBp` | Number | default: 1800 |
| `tax.serviceTaxBp` | Number | default: 1800 |
| `tax.intraState` | Boolean | default: true |
| `tax.placeOfSupply` | String |  |
| `numbering.includeYear` | Boolean | default: true |
| `numbering.padding` | Number | default: 3 |
| `numbering.invoice.material` | String | default: "MAT-INV-" |
| `numbering.invoice.labour` | String | default: "LAB-INV-" |
| `numbering.invoice.design` | String | default: "DES-INV-" |
| `numbering.invoice.service` | String | default: "SRV-INV-" |
| `numbering.invoice.additional` | String | default: "ADD-INV-" |
| `numbering.estimate` | String | default: "EST-" |
| `numbering.receipt` | String | default: "RCP-" |
| `numbering.creditNote` | String | default: "CN-" |
| `numbering.customer` | String | default: "CUS-" |
| `numbering.project` | String | default: "PRJ-" |
| `numbering.enquiry` | String | default: "ENQ-" |
| `currency` | String | default: "INR" |
| `units` | Array |  |
| `invoiceDefaults.dueDays` | Number | default: 15 |
| `invoiceDefaults.terms` | String | default: "1. Please quote the invoice number in all payment references.\n2. Material invoices reflect verified site-supplied quantities.\n3. Payments are due within the stated due date." |
| `invoiceDefaults.footerNote` | String |  |
| `estimateDefaults.validityDays` | Number | default: 30 |
| `estimateDefaults.terms` | String | default: "1. Rates are valid until the validity date stated above.\n2. Quantities are estimates; final billing follows actual site supply and measured work.\n3. Taxes as applicable." |
| `bank.bankName` | String |  |
| `bank.branch` | String |  |
| `bank.accountHolder` | String |  |
| `bank.accountNumber` | String |  |
| `bank.ifsc` | String |  |
| `bank.upiId` | String |  |
| `paymentMethods` | Array | default: ["cash","bank_transfer","upi","cheque","other"] |
| `notifications.invoiceDueReminderDays` | Number | default: 3 |
| `notifications.siteVisitReminderHours` | Number | default: 24 |
| `notifications.notifyNewEnquiry` | Boolean | default: true |
| `notifications.autoWhatsAppReminders` | Boolean | default: false |
| `documents.pdfFooter` | String | default: "This is a computer-generated document." |
| `documents.showSignature` | Boolean | default: true |
| `security.sessionTimeoutMinutes` | Number | default: 60 |
| `security.ownerGoogleEmail` | String |  |
| `theme.density` | String | enum: comfortable, compact; default: "comfortable" |
| `updatedBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"key":1}` unique

## Counter

Collection `counters`

| Field | Type | Notes |
|---|---|---|
| `_id` | String |  |
| `seq` | Number | default: 0 |

## CreditNote

Collection `creditnotes`

| Field | Type | Notes |
|---|---|---|
| `number` | String | required; unique |
| `invoice` | ObjectId | required; indexed; → Invoice |
| `invoiceNumber` | String |  |
| `customer` | ObjectId | required; indexed; → Customer |
| `project` | ObjectId | → Project |
| `date` | Date | required |
| `amount` | Number | required |
| `reason` | String | required |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"number":1}` unique, `{"invoice":1}`, `{"customer":1}`

## Customer

Collection `customers`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `name` | String | required |
| `phone` | String | required |
| `phoneNormalized` | String | indexed |
| `alternatePhone` | String |  |
| `email` | String | indexed |
| `address` | Embedded (subdocs) |  |
| `gstin` | String |  |
| `notes` | String |  |
| `source` | String | enum: website, referral, walk_in, phone, social_media, repeat, other; default: "other" |
| `status` | String | indexed; enum: lead, active, inactive, archived; default: "active" |
| `assignedManager` | ObjectId | → User |
| `openingBalance` | Number | default: 0 |
| `openingBalanceDate` | Date |  |
| `enquiry` | ObjectId | → Enquiry |
| `archivedAt` | Date |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"phoneNormalized":1}`, `{"email":1}`, `{"status":1}`, `{"name":"text","phone":"text","email":"text"}`, `{"createdAt":-1}`

## DailyWorkRegister

Collection `dailyworkregisters`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `project` | ObjectId | required; indexed; → Project |
| `date` | Date | required; indexed |
| `workCategory` | String |  |
| `stage` | ObjectId | → ProjectStage |
| `workCompleted` | String | required |
| `workLocation` | String |  |
| `labourSummary` | String |  |
| `labourCount` | Number | default: 0 |
| `workHours` | Number |  |
| `labourCost` | Number | default: 0 |
| `materialsUsed` | String |  |
| `deliveriesReceived` | String |  |
| `workQuantity` | String |  |
| `supervisor` | ObjectId | → User |
| `observations` | String |  |
| `issues` | String |  |
| `nextDayPlan` | String |  |
| `weather` | String |  |
| `photos` | Array |  |
| `status` | String | indexed; enum: draft, submitted, correction_requested, reviewed, approved; default: "draft" |
| `submittedAt` | Date |  |
| `reviewNote` | String |  |
| `reviewedBy` | ObjectId | → User |
| `reviewedAt` | Date |  |
| `stageProgressUpdate.stage` | ObjectId | → ProjectStage |
| `stageProgressUpdate.progress` | Number |  |
| `history` | Array (subdocs) |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"project":1}`, `{"date":1}`, `{"status":1}`

## DelayRecord

Collection `delayrecords`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `project` | ObjectId | required; indexed; → Project |
| `stage` | ObjectId | → ProjectStage |
| `activity` | String | required |
| `reason` | String | required |
| `responsibleParty` | String | enum: acw, customer, supplier, contractor, weather, authority, other; default: "other" |
| `delayDays` | Number |  |
| `expectedImpact` | String |  |
| `originalDate` | Date |  |
| `revisedDate` | Date |  |
| `status` | String | indexed; enum: open, mitigated, resolved; default: "open" |
| `resolutionNotes` | String |  |
| `recordedBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"project":1}`, `{"status":1}`

## Design

Collection `designs`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `project` | ObjectId | required; indexed; → Project |
| `title` | String | required |
| `category` | String | required; indexed; enum: floor_plan, architectural, structural, electrical, plumbing, elevation, render_3d, reference, other |
| `floor` | String | indexed; enum: site, foundation, ground, first, second, third, fourth, terrace, all, not_applicable; default: "not_applicable" |
| `description` | String |  |
| `designer` | ObjectId | → User |
| `status` | String | indexed; enum: draft, under_review, revision_requested, approved, rejected, archived; default: "draft" |
| `currentVersion` | String |  |
| `approvedVersion` | String |  |
| `versions` | Array (subdocs) |  |
| `approvals` | Array (subdocs) |  |
| `revisionRequests` | Array (subdocs) |  |
| `sheetSpec.scale` | String |  |
| `sheetSpec.sheetNumber` | String |  |
| `sheetSpec.structuralSignOff` | String |  |
| `archivedAt` | Date |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"project":1}`, `{"category":1}`, `{"floor":1}`, `{"status":1}`

## Enquiry

Collection `enquiries`

| Field | Type | Notes |
|---|---|---|
| `reference` | String | required; unique |
| `name` | String | required |
| `phone` | String | required |
| `phoneNormalized` | String | indexed |
| `email` | String |  |
| `service` | String |  |
| `services` | Array |  |
| `projectType` | String |  |
| `location` | String |  |
| `plotSize` | String |  |
| `budgetRange` | String |  |
| `description` | String |  |
| `preferredContact` | String | enum: phone, whatsapp, email; default: "phone" |
| `subject` | String |  |
| `referenceItem` | String |  |
| `attachments` | Array |  |
| `source` | String | indexed; enum: quote_form, contact_form, design_enquiry, material_enquiry, service_enquiry, phone, walk_in, referral, other; default: "quote_form" |
| `sourcePage` | String |  |
| `status` | String | indexed; enum: new, contacted, site_visit_scheduled, quoted, converted, closed, spam; default: "new" |
| `assignedTo` | ObjectId | → User |
| `notes` | Array (subdocs) |  |
| `customer` | ObjectId | → Customer |
| `project` | ObjectId | → Project |
| `convertedAt` | Date |  |
| `convertedBy` | ObjectId | → User |
| `submittedAt` | Date | indexed |
| `ipHash` | String |  |
| `userAgent` | String |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"reference":1}` unique, `{"phoneNormalized":1}`, `{"source":1}`, `{"status":1}`, `{"submittedAt":1}`

## Estimate

Collection `estimates`

| Field | Type | Notes |
|---|---|---|
| `number` | String | required; unique |
| `title` | String | required |
| `category` | String | enum: materials, labour, architectural_design, structural_design, construction_services, additional_work, other, combined; default: "combined" |
| `customer` | ObjectId | required; indexed; → Customer |
| `project` | ObjectId | indexed; → Project |
| `enquiry` | ObjectId | → Enquiry |
| `status` | String | indexed; enum: draft, sent, approved, rejected, expired, superseded; default: "draft" |
| `currentVersion` | Number | default: 1 |
| `versions` | Array (subdocs) |  |
| `customerSnapshot` | Embedded (subdocs) |  |
| `approvedVersion` | Number |  |
| `approvedAt` | Date |  |
| `approvedBy` | ObjectId | → User |
| `conversions` | Array (subdocs) |  |
| `duplicatedFrom` | ObjectId | → Estimate |
| `history` | Array (subdocs) |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"number":1}` unique, `{"customer":1}`, `{"project":1}`, `{"status":1}`

## Expense

Collection `expenses`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `project` | ObjectId | indexed; → Project |
| `category` | String | required; indexed; enum: material, labour, transportation, equipment_rental, design, site, administrative, other |
| `description` | String | required |
| `amount` | Number | required |
| `date` | Date | required; indexed |
| `paymentMethod` | String | required; enum: cash, bank_transfer, upi, cheque, other |
| `paymentReference` | String |  |
| `paidTo` | String | required |
| `receipts` | Array |  |
| `notes` | String |  |
| `billable` | Boolean | default: false |
| `status` | String | indexed; enum: draft, pending, approved, rejected; default: "pending" |
| `approvedBy` | ObjectId | → User |
| `approvedAt` | Date |  |
| `rejectionReason` | String |  |
| `labourPayment` | ObjectId | → LabourPayment |
| `recordedBy` | ObjectId | → User |
| `history` | Array (subdocs) |  |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"project":1}`, `{"category":1}`, `{"date":1}`, `{"status":1}`

## FileMetadata

Collection `filemetadatas`

| Field | Type | Notes |
|---|---|---|
| `originalName` | String | required |
| `storageKey` | String | required; unique |
| `driver` | String | required; enum: local, s3 |
| `mimeType` | String | required |
| `size` | Number | required |
| `checksum` | String |  |
| `visibility` | String | indexed; enum: private, public; default: "private" |
| `category` | String | indexed; enum: contract, permit, estimate, house_plan, design, invoice, receipt, site_photo, technical, expense_receipt, reference, handover, other; default: "other" |
| `title` | String |  |
| `description` | String |  |
| `tags` | Array |  |
| `module` | String | indexed |
| `entityType` | String |  |
| `entityId` | ObjectId | indexed |
| `project` | ObjectId | indexed; → Project |
| `customer` | ObjectId | indexed; → Customer |
| `uploadedBy` | ObjectId | → User |
| `uploadedVia` | String | enum: erp, public_form, system; default: "erp" |
| `archivedAt` | Date |  |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"storageKey":1}` unique, `{"visibility":1}`, `{"category":1}`, `{"module":1}`, `{"entityId":1}`, `{"project":1}`, `{"customer":1}`, `{"createdAt":-1}`

## Invitation

Collection `invitations`

| Field | Type | Notes |
|---|---|---|
| `email` | String | required; indexed |
| `name` | String |  |
| `role` | ObjectId | required; → Role |
| `projects` | Array |  |
| `tokenHash` | String | required; unique |
| `expiresAt` | Date | required |
| `status` | String | indexed; enum: pending, accepted, revoked, expired; default: "pending" |
| `invitedBy` | ObjectId | required; → User |
| `acceptedAt` | Date |  |
| `acceptedUser` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"email":1}`, `{"tokenHash":1}` unique, `{"status":1}`

## Invoice

Collection `invoices`

| Field | Type | Notes |
|---|---|---|
| `number` | String |  |
| `draftRef` | String | required; unique |
| `category` | String | required; indexed; enum: material, labour, design, service, additional |
| `customer` | ObjectId | required; indexed; → Customer |
| `project` | ObjectId | indexed; → Project |
| `estimate` | ObjectId | → Estimate |
| `invoiceDate` | Date | required |
| `dueDate` | Date | required; indexed |
| `items` | Array (subdocs) |  |
| `totals` | Embedded (subdocs) |  |
| `amountPaid` | Number | default: 0 |
| `creditedAmount` | Number | default: 0 |
| `outstanding` | Number | indexed; default: 0 |
| `status` | String | indexed; enum: draft, issued, partially_paid, paid, overdue, cancelled; default: "draft" |
| `notes` | String |  |
| `terms` | String |  |
| `billingPeriod.from` | Date |  |
| `billingPeriod.to` | Date |  |
| `instalments` | Array (subdocs) |  |
| `customerSnapshot` | Embedded (subdocs) |  |
| `projectSnapshot.name` | String |  |
| `projectSnapshot.code` | String |  |
| `projectSnapshot.siteAddress` | String |  |
| `companySnapshot` | Mixed |  |
| `issuedAt` | Date |  |
| `issuedBy` | ObjectId | → User |
| `cancelledAt` | Date |  |
| `cancelledBy` | ObjectId | → User |
| `cancellationReason` | String |  |
| `acknowledgement.acknowledged` | Boolean | default: false |
| `acknowledgement.at` | Date |  |
| `acknowledgement.acknowledgedByName` | String |  |
| `acknowledgement.method` | String |  |
| `acknowledgement.note` | String |  |
| `acknowledgement.recordedBy` | ObjectId | → User |
| `remindersSent` | Array (subdocs) |  |
| `history` | Array (subdocs) |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"draftRef":1}` unique, `{"category":1}`, `{"customer":1}`, `{"project":1}`, `{"dueDate":1}`, `{"outstanding":1}`, `{"status":1}`, `{"number":1}` unique partial, `{"customer":1,"status":1}`

## Labour

Collection `labour`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `name` | String | required |
| `type` | String | enum: worker, contractor; default: "worker" |
| `category` | String | required; indexed; enum: mason, helper, carpenter, bar_bender, shuttering, electrician, plumber, painter, tile_worker, welder, supervisor, other |
| `phone` | String |  |
| `contractor` | ObjectId | → Labour |
| `rateType` | String | enum: daily, agreed; default: "daily" |
| `dailyRate` | Number | default: 0 |
| `overtimeHourlyRate` | Number | default: 0 |
| `agreedAmount` | Number |  |
| `projects` | Array |  |
| `idProofNumber` | String |  |
| `address` | String |  |
| `status` | String | indexed; enum: active, inactive; default: "active" |
| `notes` | String |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"category":1}`, `{"projects":1}`, `{"status":1}`

## LabourAttendance

Collection `labourattendances`

| Field | Type | Notes |
|---|---|---|
| `project` | ObjectId | required; indexed; → Project |
| `labour` | ObjectId | required; indexed; → Labour |
| `date` | Date | required; indexed |
| `status` | String | required; enum: present, absent, half_day, leave, holiday |
| `overtimeHours` | Number | default: 0 |
| `rateSnapshot` | Number | default: 0 |
| `overtimeRateSnapshot` | Number | default: 0 |
| `wage` | Number | default: 0 |
| `notes` | String |  |
| `recordedBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"project":1}`, `{"labour":1}`, `{"date":1}`, `{"labour":1,"date":1}` unique

## LabourPayment

Collection `labourpayments`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `labour` | ObjectId | required; indexed; → Labour |
| `project` | ObjectId | indexed; → Project |
| `amount` | Number | required |
| `date` | Date | required |
| `method` | String | required; enum: cash, bank_transfer, upi, cheque, other |
| `reference` | String |  |
| `periodFrom` | Date |  |
| `periodTo` | Date |  |
| `notes` | String |  |
| `expense` | ObjectId | → Expense |
| `recordedBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"labour":1}`, `{"project":1}`

## LedgerAdjustment

Collection `ledgeradjustments`

| Field | Type | Notes |
|---|---|---|
| `customer` | ObjectId | required; indexed; → Customer |
| `project` | ObjectId | → Project |
| `date` | Date | required |
| `direction` | String | required; enum: debit, credit |
| `amount` | Number | required |
| `reason` | String | required |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"customer":1}`

## Material

Collection `materials`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `name` | String | required |
| `category` | String | required; indexed; enum: cement, steel, sand, aggregate, bricks, blocks, tiles, paint, plumbing, electrical, wood, hardware, concrete, finishing, other |
| `description` | String |  |
| `brand` | String |  |
| `grade` | String |  |
| `unit` | String | required |
| `currentRate` | Number | required |
| `rateUpdatedAt` | Date |  |
| `rateHistory` | Array (subdocs) |  |
| `image` | ObjectId | → FileMetadata |
| `preferredSupplier` | ObjectId | → Supplier |
| `status` | String | indexed; enum: active, inactive; default: "active" |
| `notes` | String |  |
| `showOnPublicSite` | Boolean | indexed; default: false |
| `publicIndicativePrice` | Number |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"category":1}`, `{"status":1}`, `{"showOnPublicSite":1}`, `{"name":1}`

## MaterialSupply

Collection `materialsupplies`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `project` | ObjectId | required; indexed; → Project |
| `planItem` | ObjectId | indexed; → ProjectMaterialPlan |
| `material` | ObjectId | required; indexed; → Material |
| `materialSnapshot.code` | String |  |
| `materialSnapshot.name` | String |  |
| `materialSnapshot.category` | String |  |
| `materialSnapshot.brand` | String |  |
| `materialSnapshot.unit` | String |  |
| `type` | String | enum: delivery, return, correction; default: "delivery" |
| `qtyMilli` | Number | required |
| `rate` | Number | required |
| `transportCharge` | Number | default: 0 |
| `amount` | Number | required |
| `supplyDate` | Date | required; indexed |
| `supplier` | ObjectId | → Supplier |
| `supplierName` | String |  |
| `challanNumber` | String |  |
| `deliveryNotes` | String |  |
| `correctionReason` | String |  |
| `documents` | Array |  |
| `verifiedBy` | ObjectId | → User |
| `billingStatus` | String | indexed; enum: unbilled, invoiced, not_billable; default: "unbilled" |
| `invoice` | ObjectId | → Invoice |
| `recordedBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"project":1}`, `{"planItem":1}`, `{"material":1}`, `{"supplyDate":1}`, `{"billingStatus":1}`

## MessageTemplate

Collection `messagetemplates`

| Field | Type | Notes |
|---|---|---|
| `name` | String | required |
| `key` | String | required; unique |
| `category` | String | enum: billing, collections, site_ops, design, quotation, general; default: "general" |
| `channels` | Array |  |
| `whatsappTemplateName` | String |  |
| `language` | String | default: "en" |
| `subject` | String |  |
| `body` | String | required |
| `variables` | Array |  |
| `active` | Boolean | default: true |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"key":1}` unique

## Notification

Collection `notifications`

| Field | Type | Notes |
|---|---|---|
| `user` | ObjectId | required; indexed; → User |
| `type` | String | required |
| `title` | String | required |
| `message` | String |  |
| `link` | String |  |
| `priority` | String | enum: low, normal, high; default: "normal" |
| `entityType` | String |  |
| `entityId` | ObjectId |  |
| `readAt` | Date |  |
| `dedupeKey` | String |  |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"user":1}`, `{"user":1,"readAt":1,"createdAt":-1}`, `{"user":1,"dedupeKey":1}` unique partial

## PasswordResetToken

Collection `passwordresettokens`

| Field | Type | Notes |
|---|---|---|
| `user` | ObjectId | required; indexed; → User |
| `tokenHash` | String | required; unique |
| `expiresAt` | Date | required |
| `usedAt` | Date |  |
| `requestedIp` | String |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"user":1}`, `{"tokenHash":1}` unique

## Payment

Collection `payments`

| Field | Type | Notes |
|---|---|---|
| `receiptNumber` | String | required; unique |
| `customer` | ObjectId | required; indexed; → Customer |
| `project` | ObjectId | indexed; → Project |
| `amount` | Number | required |
| `date` | Date | required; indexed |
| `method` | String | required; enum: cash, bank_transfer, upi, cheque, other |
| `reference` | String |  |
| `notes` | String |  |
| `attachments` | Array |  |
| `allocations` | Array (subdocs) |  |
| `allocatedAmount` | Number | default: 0 |
| `unallocatedAmount` | Number | indexed; default: 0 |
| `isAdvance` | Boolean | default: false |
| `status` | String | indexed; enum: recorded, voided; default: "recorded" |
| `voidedAt` | Date |  |
| `voidedBy` | ObjectId | → User |
| `voidReason` | String |  |
| `idempotencyKey` | String |  |
| `customerSnapshot` | Embedded (subdocs) |  |
| `recordedBy` | ObjectId | → User |
| `history` | Array (subdocs) |  |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"receiptNumber":1}` unique, `{"customer":1}`, `{"project":1}`, `{"date":1}`, `{"unallocatedAmount":1}`, `{"status":1}`, `{"idempotencyKey":1}` unique partial

## Project

Collection `projects`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `name` | String | required |
| `customer` | ObjectId | required; indexed; → Customer |
| `projectType` | String | enum: residential_house, duplex, villa, multi_storey_residential, renovation, commercial, design_only, other; default: "residential_house" |
| `configuration` | String |  |
| `siteAddress` | String |  |
| `city` | String |  |
| `description` | String |  |
| `plotArea` | String |  |
| `plotDimensions` | String |  |
| `builtUpArea` | String |  |
| `floors` | Number |  |
| `startDate` | Date |  |
| `expectedCompletionDate` | Date |  |
| `actualCompletionDate` | Date |  |
| `budget` | Number | default: 0 |
| `budgetBreakdown.design` | Number | default: 0 |
| `budgetBreakdown.material` | Number | default: 0 |
| `budgetBreakdown.labour` | Number | default: 0 |
| `budgetBreakdown.supervision` | Number | default: 0 |
| `budgetBreakdown.other` | Number | default: 0 |
| `status` | String | indexed; enum: enquiry, planning, design, quotation, approved, in_progress, on_hold, completed, handed_over, cancelled; default: "planning" |
| `manager` | ObjectId | indexed; → User |
| `team` | Array |  |
| `notes` | String |  |
| `enquiry` | ObjectId | → Enquiry |
| `materialPlanStatus` | String | enum: draft, finalized; default: "draft" |
| `materialPlanFinalizedAt` | Date |  |
| `materialPlanFinalizedBy` | ObjectId | → User |
| `isPublic` | Boolean | indexed; default: false |
| `publicProfile.title` | String |  |
| `publicProfile.summary` | String |  |
| `publicProfile.category` | String |  |
| `publicProfile.location` | String |  |
| `publicProfile.highlights` | Array |  |
| `publicProfile.coverImage` | ObjectId | → FileMetadata |
| `publicProfile.gallery` | Array |  |
| `publicProfile.showStatus` | Boolean | default: true |
| `handover.status` | String | enum: not_started, prepared, completed; default: "not_started" |
| `handover.checklist` | Array (subdocs) |  |
| `handover.handoverDate` | Date |  |
| `handover.receivedBy` | String |  |
| `handover.notes` | String |  |
| `handover.documents` | Array |  |
| `handover.recordedBy` | ObjectId | → User |
| `handover.finalInspectionDate` | Date |  |
| `handover.finalInspectionNotes` | String |  |
| `history` | Array (subdocs) |  |
| `archivedAt` | Date |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"customer":1}`, `{"status":1}`, `{"manager":1}`, `{"team":1}`, `{"isPublic":1}`, `{"createdAt":-1}`

## ProjectActivity

Collection `projectactivities`

| Field | Type | Notes |
|---|---|---|
| `project` | ObjectId | required; indexed; → Project |
| `type` | String | required |
| `message` | String | required |
| `actor` | ObjectId | → User |
| `entityType` | String |  |
| `entityId` | ObjectId |  |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"project":1}`, `{"project":1,"createdAt":-1}`

## ProjectMaterialPlan

Collection `projectmaterialplans`

| Field | Type | Notes |
|---|---|---|
| `project` | ObjectId | required; indexed; → Project |
| `material` | ObjectId | required; → Material |
| `materialSnapshot.code` | String |  |
| `materialSnapshot.name` | String |  |
| `materialSnapshot.category` | String |  |
| `materialSnapshot.brand` | String |  |
| `materialSnapshot.grade` | String |  |
| `materialSnapshot.unit` | String |  |
| `plannedQtyMilli` | Number | required |
| `projectRate` | Number | required |
| `catalogueRateAtPlanning` | Number |  |
| `rateSource` | String | enum: catalogue, override, estimate; default: "catalogue" |
| `estimate` | ObjectId | → Estimate |
| `notes` | String |  |
| `status` | String | enum: active, cancelled; default: "active" |
| `history` | Array (subdocs) |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"project":1}`, `{"project":1,"material":1,"status":1}`

## ProjectStage

Collection `projectstages`

| Field | Type | Notes |
|---|---|---|
| `project` | ObjectId | required; indexed; → Project |
| `name` | String | required |
| `order` | Number | default: 0 |
| `description` | String |  |
| `responsible` | Array |  |
| `plannedStart` | Date |  |
| `plannedEnd` | Date |  |
| `actualStart` | Date |  |
| `actualEnd` | Date |  |
| `progress` | Number | default: 0 |
| `status` | String | enum: not_started, in_progress, completion_requested, completed, on_hold; default: "not_started" |
| `notes` | String |  |
| `photos` | Array |  |
| `completionRequest.by` | ObjectId | → User |
| `completionRequest.at` | Date |  |
| `completionRequest.note` | String |  |
| `approvedBy` | ObjectId | → User |
| `approvedAt` | Date |  |
| `history` | Array (subdocs) |  |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"project":1}`

## PublicDesign

Collection `publicdesigns`

| Field | Type | Notes |
|---|---|---|
| `title` | String | required |
| `style` | String | enum: modern, traditional, contemporary, minimal, other; default: "modern" |
| `category` | String | enum: elevation, floor_plan, render_3d, interior, other; default: "elevation" |
| `floors` | String |  |
| `plotSize` | String |  |
| `description` | String |  |
| `images` | Array |  |
| `featured` | Boolean | default: false |
| `published` | Boolean | default: false |
| `order` | Number | default: 0 |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

## PublicService

Collection `publicservices`

| Field | Type | Notes |
|---|---|---|
| `slug` | String | required; unique |
| `title` | String | required |
| `shortDescription` | String |  |
| `description` | String |  |
| `included` | Array |  |
| `benefits` | Array |  |
| `icon` | String | default: "Building2" |
| `image` | ObjectId | → FileMetadata |
| `ctaLabel` | String | default: "Request a Quote" |
| `order` | Number | default: 0 |
| `published` | Boolean | default: true |
| `featured` | Boolean | default: false |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"slug":1}` unique

## Role

Collection `roles`

| Field | Type | Notes |
|---|---|---|
| `key` | String | required; unique |
| `name` | String | required |
| `description` | String |  |
| `permissions` | Array |  |
| `isSystem` | Boolean | default: false |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"key":1}` unique

## Session

Collection `sessions`

| Field | Type | Notes |
|---|---|---|
| `user` | ObjectId | required; indexed; → User |
| `tokenHash` | String | required; unique |
| `expiresAt` | Date | required |
| `revokedAt` | Date |  |
| `revokedReason` | String |  |
| `userAgent` | String |  |
| `ip` | String |  |
| `lastUsedAt` | Date |  |
| `rotatedFrom` | ObjectId | → Session |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"user":1}`, `{"tokenHash":1}` unique, `{"expiresAt":1}`

## SiteIssue

Collection `siteissues`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `project` | ObjectId | required; indexed; → Project |
| `title` | String | required |
| `description` | String |  |
| `priority` | String | indexed; enum: low, medium, high, critical; default: "medium" |
| `responsible` | ObjectId | → User |
| `reportedBy` | ObjectId | → User |
| `reportedDate` | Date |  |
| `dueDate` | Date |  |
| `status` | String | indexed; enum: open, in_progress, resolved, closed; default: "open" |
| `resolution` | String |  |
| `resolvedAt` | Date |  |
| `resolvedBy` | ObjectId | → User |
| `attachments` | Array |  |
| `history` | Array (subdocs) |  |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"project":1}`, `{"priority":1}`, `{"status":1}`

## SiteVisit

Collection `sitevisits`

| Field | Type | Notes |
|---|---|---|
| `code` | String | required; unique |
| `project` | ObjectId | required; indexed; → Project |
| `scheduledAt` | Date | required; indexed |
| `endAt` | Date |  |
| `visitor` | ObjectId | → User |
| `visitorName` | String |  |
| `purpose` | String | required |
| `instructions` | String |  |
| `status` | String | indexed; enum: scheduled, completed, rescheduled, cancelled; default: "scheduled" |
| `observations` | String |  |
| `customerFeedback` | String |  |
| `issuesFound` | String |  |
| `recommendations` | String |  |
| `photos` | Array |  |
| `followUpDate` | Date |  |
| `completedAt` | Date |  |
| `notifyCustomer` | Boolean | default: false |
| `linkedDpr` | ObjectId | → DailyWorkRegister |
| `enquiry` | ObjectId | → Enquiry |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"code":1}` unique, `{"project":1}`, `{"scheduledAt":1}`, `{"status":1}`

## Supplier

Collection `suppliers`

| Field | Type | Notes |
|---|---|---|
| `name` | String | required |
| `contactPerson` | String |  |
| `phone` | String |  |
| `email` | String |  |
| `address` | String |  |
| `gstin` | String |  |
| `notes` | String |  |
| `status` | String | enum: active, inactive; default: "active" |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

## Testimonial

Collection `testimonials`

| Field | Type | Notes |
|---|---|---|
| `customerName` | String | required |
| `location` | String |  |
| `projectLabel` | String |  |
| `quote` | String | required |
| `consentConfirmed` | Boolean | default: false |
| `published` | Boolean | default: false |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

## User

Collection `users`

| Field | Type | Notes |
|---|---|---|
| `name` | String | required |
| `email` | String | required; unique |
| `phone` | String |  |
| `designation` | String |  |
| `licenseNumber` | String |  |
| `passwordHash` | String | hidden by default |
| `role` | ObjectId | required; → Role |
| `status` | String | indexed; enum: active, suspended, invited; default: "active" |
| `isOwner` | Boolean | default: false |
| `googleLinked` | Boolean | default: false |
| `failedLoginAttempts` | Number | default: 0; hidden by default |
| `lockUntil` | Date | hidden by default |
| `tokenVersion` | Number | default: 0 |
| `lastLoginAt` | Date |  |
| `lastActiveAt` | Date |  |
| `passwordChangedAt` | Date |  |
| `avatarFile` | ObjectId | → FileMetadata |
| `notificationPrefs.inApp` | Boolean | default: true |
| `notificationPrefs.email` | Boolean | default: false |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"email":1}` unique, `{"status":1}`

## WhatsAppMessage

Collection `whatsappmessages`

| Field | Type | Notes |
|---|---|---|
| `communicationLog` | ObjectId | indexed; → CommunicationLog |
| `to` | String | required |
| `templateName` | String |  |
| `language` | String |  |
| `parameters` | Array |  |
| `bodyPreview` | String |  |
| `documentFile` | ObjectId | → FileMetadata |
| `providerMessageId` | String | indexed |
| `status` | String | indexed; enum: queued, sent, delivered, read, failed, not_configured; default: "queued" |
| `statusHistory` | Array (subdocs) |  |
| `error` | String |  |
| `attempts` | Number | default: 0 |
| `lastAttemptAt` | Date |  |
| `sentBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"communicationLog":1}`, `{"providerMessageId":1}`, `{"status":1}`

## WorkAssignment

Collection `workassignments`

| Field | Type | Notes |
|---|---|---|
| `project` | ObjectId | required; indexed; → Project |
| `stage` | ObjectId | → ProjectStage |
| `title` | String | required |
| `description` | String |  |
| `isMilestone` | Boolean | default: false |
| `assignedUsers` | Array |  |
| `assignedLabour` | Array |  |
| `startDate` | Date |  |
| `dueDate` | Date |  |
| `status` | String | indexed; enum: todo, in_progress, completion_requested, completed, cancelled; default: "todo" |
| `completion.requestedBy` | ObjectId | → User |
| `completion.requestedAt` | Date |  |
| `completion.note` | String |  |
| `completion.photos` | Array |  |
| `approvedBy` | ObjectId | → User |
| `approvedAt` | Date |  |
| `history` | Array (subdocs) |  |
| `createdBy` | ObjectId | → User |
| `_id` | ObjectId |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Indexes: `{"project":1}`, `{"status":1}`
