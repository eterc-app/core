# Non-negotiable UI rules

These rules apply to every screen, component, and future change in the starter.
They override older examples in `docs/design-system.md` where the two disagree.

## 1. Navigation must not reload the shell

- Sidebar, top-bar, and account-menu destinations inside the app use `next/link`.
- Never use a plain `<a href>` for an internal route.
- The authenticated shell is mounted by `src/app/(shell)/layout.tsx`
  through `AdminShell`; do not move `AdminTemplate` back into `Templates.admin`
  or into individual pages. That remounts the sidebar on every navigation.
  The shell layout must stay above the `[[...segments]]` dynamic segment so the
  dynamic param change does not remount the sidebar.
- A page that shares the workspace navbar must not force a browser reload when it
  is opened. The navbar, sidebar, and their state stay in place.

## 2. Buttons carry one word

- Every visible button label is a single word, with or without an icon.
  Examples: `Save`, `Create`, `Delete`, `Refresh`, `Open`, `Import`, `Retry`.
- Do not write `Save changes`, `Create API key`, `New collection`, `Open app`, or
  any other multi-word label. Put the object in the dialog title or page title.
- Top-bar actions are icon-only with an accessible name and a tooltip where the
  icon is not universal.

## 3. There is no page header component

- `PageHeader` has been removed and must not be reintroduced, imported, copied,
  or recreated under another name.
- Page identity comes from the top-bar breadcrumb/title.
- Page actions live in the top-bar action slot through `PageActionsPortal` and
  `PageActions`. They appear as icons when the page loads.
- The page body starts with working content. Do not add a local title block,
  hero, eyebrow, or "page header" row.

## 4. No descriptions

- Do not render explanatory copy, subtitles, helper text, hint text, card
  descriptions, empty-state descriptions, or field notes.
- Labels, values, statuses, validation errors, and destructive consequences are
  allowed. A destructive confirmation may state what will be lost.
- Keep user-authored data (for example a collection's own description field or a
  task description) out of this rule. The rule is about interface copy.

## 5. No placeholders on labelled fields

- A field with a visible `Label`, an `aria-label`, or a bound `id` must not show
  a placeholder.
- `Input` and `Textarea` suppress placeholders when an `id` is present.
  `SelectValue` suppresses its placeholder when its trigger has an `id`.
- Search fields that have no visible label may keep a short placeholder.

## 6. Every popup is a sidebar

- Modal popups render as a right-side sheet. The shared `DialogContent` already
  renders as a sidebar; do not add centered-dialog overrides.
- A sidebar has exactly one close control: the `X` in its header.
- A sidebar has one primary action. Use `Save`, `Create`, `Import`, or the single
  action that completes the task. Add a second action only when the workflow
  genuinely requires it.
- Do not add `Cancel` or `Close` buttons in a sidebar footer. The header `X` is
  the cancel/close affordance.
- Popovers, dropdown menus, comboboxes, and selects are inline menus, not modal
  popups, and may stay anchored to their trigger.

## 7. Tables sit directly on the working area

- A table is a large surface: it uses the gray working-area background, not a
  white card.
- Tables have no outer card, border, radius, or elevation. The table header uses
  the slightly darker `bg-surface-subtle`; body rows stay on the gray canvas.
- Exception: `/admin/apps` table headers use the white control fill
  (`bg-control`); the table borders and row rules stay unchanged.
- Body rows are separated by a 1 px horizontal rule.
- Header cells are separated by 1 px vertical rules.
- The shared `Table` primitive and `.app-page table` rules enforce the surface,
  row lines, and header rules. Do not add a white wrapper around them.

## 8. White is reserved for controls, shell chrome, and menus

- The content base layer is gray: page, tables, sections, cards, drawers, and
  dialogs. Content surfaces have no white fill, no card, and no elevation.
- White is used for input-height controls: inputs, select/dropdown triggers,
  checkboxes, radios, switches, small buttons, badges, tabs, and chips.
- White is also used for the shell chrome (left navigation, Content collection
  rail, top bar, right workspace/AI rail) and for menus (dropdown, select,
  account, popover, color picker, autocomplete, and context menus). These are
  the only large white surfaces. They use a 1 px border, no shadow, and no
  elevation.
- Every white element has a 1 px border and an 8 px control radius. A white
  rectangle without a border is not allowed. Never use `bg-white`; use
  `bg-control` for controls, `bg-sidebar`/`bg-assistant-sidebar` for chrome,
  and `bg-menu` for menus.
- Anything taller than a field in the content area is gray: textareas, code
  editors, rich-text editors, tables, lists, panels, drawers, and dialogs.
  Those surfaces may keep a 1 px boundary, but they do not use a white
  background or a shadow.
- A checkbox or radio inside a group must stay within the control's footprint;
  it must not add padding or height to the surrounding row.
- The control fill is `--control`; the chrome fill is `--sidebar` /
  `--assistant-sidebar`; the menu fill is `--menu`; the content fill is
  `--background`/`--card`. Do not use `bg-card` as a white card.

## Enforcement

`npm run styles:check` fails on:

- `PageHeader` references or a recreated page-header component
- multi-word literal button labels
- a centered `DialogContent`
- `Cancel` or `Close` inside `DialogFooter`
- a white table surface, missing header divider, or missing row rule
- white content surfaces, cards, drawers, or dialogs
- white shell chrome or menus without a 1 px border or with a shadow
- a missing `bg-control` fill on an input-height control
- placeholders that bypass the shared labelled-field suppression

Run `npm run typecheck`, `npm run styles:check`, `npm run lint`, and
`npm run build` after any UI change.
