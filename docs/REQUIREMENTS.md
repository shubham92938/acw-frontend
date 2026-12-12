# Frontend requirements and mapping

- One React app, JavaScript/JSX, responsive public website and staff workspace preview.
- ACW branding and forest-green architectural visual language; selected landing concept in `designs/`.
- Public: home, about, services and details, projects, designs, materials, contact and quote.
- Workspace: dashboard, enquiries, customers, projects, designs, materials, site operations, labour, estimates, expenses, invoices, payments and ledger, communication, team, reports, documents, notifications and settings.
- Materials represent a catalogue, project planning and actual project supply only; never warehouse inventory.
- Clearly label fictional sample projects, customer records and amounts as examples; never present them as actual company details, reviews or successful transactions.
- This frontend alone cannot enforce private access or save enquiries. See `DEVELOPMENT_PROGRESS.md` for implementation status.
- Customers have cards opening project-scoped designs, material plans and supply, site progress and draft records. A report preview supports selectable sections, text editing and an explicit manual messaging handoff; frontend filtering is not authorization and draft amounts are not verified.
