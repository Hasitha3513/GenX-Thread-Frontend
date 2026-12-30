# HMTP design system

## Visual language

Preserve the approved product photography, footage, rotating globe, tyre fitment sequence and seasonal calendar. The dark customer masthead, warm gold accents and light workspace distinguish the two contexts. Keep commerce screens legible for long inventory and HR sessions. There is no separate user-selectable dark ERP theme in this release.

Use src/styles/tokens.css as the source for new commerce styles. Existing CSS names alias the new tokens so current screens can migrate gradually.

| Purpose | Tokens and usage |
| --- | --- |
| Action | --brand, gold #ffbb21 with dark text. Use for the primary action. |
| Surface | --surface and --surface-muted, with --border for separators |
| Text | --text and --text-secondary. Barlow body with --display for condensed headings. |
| Scale | --text-sm, 1rem body, --text-lg, fluid --text-title |
| Feedback | --success, --critical and --focus. Pair colour with text or an accessible name. |
| Space | --space-1 to --space-6 represent 4, 8, 12, 16, 22 and 32 px |
| Shape | --radius-sm, --radius-md, --radius-lg and --shadow-dialog |

## Reuse before adding a control

- Use native buttons for actions and links for navigation. Reuse .btn, .gold and .icon. Lucide icons supplement labels. Name icon-only controls. Mark decorative icons as hidden from assistive technology.
- Reuse Field, Form, Badge, Photo, the existing page header and workspace feedback. Use a labelled native select, date input or file input for simple fields. Login uses a schema, inline errors and a submit action. Do not place real staff details in demos.
- Prefer SearchBox, Empty, Loading and Recovery for consistent states. A failure should identify the next safe action. The storage recovery action downloads a copy without overwriting saved records.
- Use Dialog with a descriptive title and a visible close action. Preserve Escape, native modal focus containment, scroll restoration and focus return. Confirm sensitive changes using existing approval workflows.
- Pass role-filtered navigation labels into Breadcrumbs. Indicate the current location. Use an actual link only for a reachable ancestor.
- Use Grid for ordinary workspace records and DataGrid for the underlying typed component. Provide column labels and corresponding cell values in the same order. Provide a CSV mapper only for data the user may export. The View panel contains sort, visibility and selection controls. Hidden columns are a display preference. Export can still contain those fields. Apply access rules before constructing rows.
- Keep compact and print views free of redundant controls. Retain existing charts, dashboard cards, tabs, mobile navigation, upload controls and feedback patterns. Extract additional primitives when a second consumer has the same behaviour.

## Responsive and accessibility checks

At 760 px and below the commerce layout adapts to small screens. Preserve per-cell labels, usable search and mobile sort options. Check a short desktop window as well as narrow screens. Keep visible focus outlines, allow text wrapping, avoid hover-only controls and honour reduced motion. Check print previews separately. Aim for WCAG 2.2 AA and record the scope of any audit. See TESTING_STRATEGY.md for the screens covered.
