# Development progress

## 2026-12-09 — fresh frontend rebuild

At the user's explicit request, the previous application files were cleared and the frontend was rebuilt in this repository, keeping Git history and the selected visual concept. One React/Vite application contains both public routes and the `/erp` workspace preview; no server code was created.

### Implemented
- Responsive landing page based on the selected cinematic concept, with generated architectural and material illustrations labelled as concepts.
- About, services and seven service detail pages, projects, designs, materials, contact, quote and not-found routes.
- Responsive navigation, mobile menu, accessible labels and focus styles, public forms with native validation and an honest unsent state.
- Staff workspace navigation and empty-state shells for the requested modules, including selectable design, materials and site tabs. No private records or sample financial figures.
- Production build and jsdom smoke tests for navigation, form preview and workspace tabs.

### Not complete
- The project, design and material galleries do not contain approved ACW content. Enquiries are not transmitted or stored.
- The workspace has no authentication, authorization or data persistence. Its module shells are not full CRUD, financial, drawing viewer, attendance, reporting or communication workflows; do not use them for real private data.
- Browser/device visual QA and comprehensive accessibility tests remain to be done. All 103 reference filenames were listed in a prior session; only homepage, services and dashboard screenshots were visually examined in that session.

### Next task
Build out the workspace frontend module by module, beginning with customer and project management screens and their loading, empty, error and validation states; then implement the floor-wise design and material-planning workflows. Keep these honest frontend-only previews until an authorized data service is available.
