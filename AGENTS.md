<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project layout

`src/engine` is the request and database core. `src/modules` holds features and
views. `src/modules/templates/manifests` defines the app templates. App data
lives in collections; pages are composed from widgets.

## Shipping changes

Public releases are cut from `main`. Bump `eterc.starterVersion` in
`package.json` when the starter changes, and update `CHANGELOG.md`. Keep the
database template (`prisma/template.db`) clean; never commit `prisma/dev.db`,
`.eterc`, or runtime data under `data/settings`.

## UI contract (read before changing any screen)

The non-negotiable UI rules live in [`docs/ui-rules.md`](docs/ui-rules.md).
Do not reintroduce `PageHeader`, page descriptions, placeholder text on labelled
fields, centered modal dialogs, multi-word button labels, white table/card
surfaces, or full-page reloads for internal navigation.

White is reserved for input-height controls, shell chrome, and menus.
Controls use `bg-control`, sidebars/top bar use `bg-sidebar`, menus use
`bg-menu`, and all content surfaces are gray (`bg-background`). White chrome
and menus keep a 1 px border, no shadow, and no elevation.


<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
