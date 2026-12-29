# TYRE STORE WEB

Keep the HMTP public catalogue, customer store and ERP in one React project. Read SPEC.md, ARCHITECTURE.md, DESIGN_SYSTEM.md and TESTING_STRATEGY.md before structural changes. Track staged migration in TASKS.md. Keep branch names and review status accurate.

- Start significant changes on a separate feature branch. Preserve existing work and the last reviewed business behaviour.
- Keep the frontend demonstration separate from any future server. Never use real employee, financial or customer details in examples or test fixtures.
- Make new application logic strict TypeScript. Use public module interfaces. Keep the Node-tested JavaScript domain executable and typed at integration boundaries as it migrates.
- Verify storage compatibility, direct URLs, responsive layouts, role access and the static catalogue. Run the commands in DEVELOPMENT_GUIDE.md.
- Obtain authorization before pushing, merging or deploying.
