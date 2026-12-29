# Frontend architecture migration

## Audit and impact before editing application code

Measured at `786d4b4` using Node 24.24.0 and npm 11.21.3. React 19.2.9 and Vite 7.3.8 served five HTML entry points. The public application also rendered catalogue pages at build time. The workspace used Context, local state, browser storage, local transaction rules, hand-written navigation and CSS. There were 65 JS and 73 JSX source files with 38,740 lines. No TypeScript or lint gate was configured.

The original checks passed 214 business tests, 144 route and locale renders, 5 generated-page tests and 10 browser journeys over two viewport widths. Production generated 113 pages. The 10 application JS files under dist/assets totalled 1,099,409 bytes and 364,469 bytes compressed individually at gzip level 6. This aggregate includes lazy chunks and excludes OCR binaries.

Two cyclic groups contained five files each. The profit calculator imported the transaction engine for a sum function. Page markup lived inside the ERP operations implementation, creating reverse imports through tables, tyre screens and documents. Other risks include a 1,352-line transaction engine, mixed session and UI code, repeated storage reads and client-only access control.

## Staged plan

1. Establish this baseline and preserve the previous branch.
2. Trace cycles, browser storage dependencies, identity flows and route assumptions.
3. Keep the existing static renderer, schema and browser demo. Slice out independent capabilities behind public interfaces. Roll back by returning to the previous branch without clearing browser data.
4. Add strict TS, incremental JS support, aliases, dependency checks and reproducible tooling.
5. Extract session, persistence, route protection and authentication. Remove the observed import cycles.
6. Standardize tokens, feedback and accessible table capabilities without replacing approved visual design.
7. Isolate network operations and client preferences. Gate dependencies and imports in CI.
8. Run functional, structural, accessibility and bundle comparisons. Record outstanding work.
