# Eterc Starter design system

This document is the visual contract for the Eterc Starter web frontend. It adapts the
canonical Eterc Studio admin design system to a browser application. The implementation source
of truth is `src/app/globals.css` plus the primitives in `src/components/ui` and the shared page
components in `src/components/app`. When this document and a one-off class disagree, the document
wins and the class must be removed or promoted into a primitive.

> **Read `docs/ui-rules.md` first.** It records the non-negotiable rules that override older
> examples in this document: no `PageHeader`, no interface descriptions, no placeholders on
> labelled fields, one-word button labels, side-sheet-only modals with a single close and primary
> action, flat gray tables with row and header rules, and client-side navigation for the shell.

The starter remains CMS-first and private by default. The visual system must not change setup,
authentication, roles, API keys, media, database, or routing behavior.

## 1. Non-negotiable rules

1. Use design tokens or shared primitives. Do not introduce raw hex colors, Tailwind palette
   colors (`slate`, `blue`, `emerald`, `amber`, `violet`, etc.), or page-level shadows.
2. Use the type scale in section 3. Do not add arbitrary `text-[13px]`, `font-bold`, oversized
   display headings, or all-caps section labels.
3. Controls use an 8 px radius and a 1 px border. Large surfaces are flat gray with no card,
   no elevation, and no decorative radius. Pills and avatars may be fully round. Do not use
   `rounded-2xl`, `rounded-3xl`, or arbitrary radii.
4. Use 1 px borders. Do not use 2 px borders, colored glow rings, or border opacity variants for
   neutral dividers.
5. Use black for primary actions and field focus. The navy brand color is for identity accents
   only.
6. Use labels selectively. A field label is required when the value is not self-evident. Do not
   render a description, helper text, hint, or note. Validation errors and destructive
   consequences are not descriptions.
7. The top bar is global workspace chrome and owns page identity and page actions. There is no
   `PageHeader` component and pages must not recreate one. Page actions are icon-only buttons in
   the top-bar action slot.
8. Every authenticated page root uses `app-page`. Auth, setup, and public pages use their own
   full-screen surface but the same tokens and type scale.
9. White is reserved for input-height controls, shell chrome, and menus. Controls use
   `bg-control`, sidebars/top bar use `bg-sidebar`, menus use `bg-menu`. Content surfaces use
   the gray base layer with no card, no elevation, and no outer radius.
10. White chrome and menus keep a 1 px border, no shadow, and no elevation. A white content
   element may never be taller than a field.
11. Run `npm run typecheck`, `npm run styles:check`, `npm run lint`, and `npm run build` before
   considering a UI change complete.

## 2. Color tokens

Light mode is canonical. Dark mode is an adaptation of the same hierarchy and must not invent new
accents.

| Token | Light | Use |
| --- | --- | --- |
| `--background` | `#ededed` | Base layer: page, shell, tables, sections, dialogs, sheets, menus |
| `--card` | `#ededed` | Large-surface alias; never use it as a white card |
| `--control` | `#ffffff` | Input-height controls only: inputs, selects, checkboxes, radios, small buttons, badges, tabs, chips |
| `--menu` | `#ffffff` | Dropdown, select, account, popover, color picker, autocomplete, and context menus |
| `--sidebar` / `--assistant-sidebar` | `#ffffff` | Left navigation, top bar, Content collection rail, right workspace/AI rail |
| `--popover` | `#ededed` | Dialogs and sheets; flat gray overlays |
| `--assistant-icon-surface` | `#e3e3e3` | Icon wells |
| `--foreground` | `#000000` | Primary text and primary actions |
| `--muted-foreground` | `#666666` | Secondary text, notes, placeholders |
| `--border` | `#d9d9d9` | Table, divider, and control borders |
| `--input` | `#cccccc` | Field borders and scrollbar thumb |
| `--primary` | `#000000` | Primary button, checked control, focus |
| `--primary-foreground` | `#ffffff` | Text on primary |
| `--secondary` / `--muted` | `#e3e3e3` | Selected rows, hover states, icon wells |
| `--brand` | `#11355d` | Identity accents (brand marks, code/folder icons) |
| `--destructive` | `#a51d2d` | Destructive text and tinted destructive actions |
| `--success` | `#2e7d32` | Healthy status only |
| `--warning` | `#b26a00` | Attention states only |
| `--surface-subtle` | `#e3e3e3` | Table headers, footers, inset wells, hover |
| `--surface-inverted` | `#0e1c2f` | Tooltip surface |
| `--overlay` | `rgb(38 50 56 / 0.8)` | Dialog and mobile-navigation scrim |

Rules:

- White is reserved for input-height controls, shell chrome, and menus. White chrome and menus
  have a 1 px border, no shadow, and no elevation. No white content element may be taller than
  a field.
- Content surfaces are the gray base layer with no card, no elevation, and no outer radius.
  Use spacing and 1 px rules to separate them.
- Semantic tints are allowed only for semantic states, for example
  `border-destructive/30 bg-destructive/5 text-destructive`.
- Never use a semantic color as decoration. A healthy row does not get a green tint unless it
  communicates health.
- Do not use the old starter blue (`#2563eb`), emerald/blue status accents, or blue-tinted
  surfaces. The canvas is neutral gray and the primary action is black.
- `text-white`, `bg-white`, and `bg-card` as a card fill are forbidden; use `bg-control` for
  controls, `bg-sidebar`/`bg-assistant-sidebar` for chrome, `bg-menu` for menus, and
  `bg-background` for content surfaces.

## 3. Typography

Fonts are self-hosted by `next/font/google`: Inter for UI and Fira Mono for machine-readable
values. If the font download fails at build time, the CSS falls back to the system sans/mono
stack; do not switch to a runtime font CDN.

| Role | Class / recipe | Size / line | Weight |
| --- | --- | --- | --- |
| Body | default | 14 / 22 | 500 |
| Label | `Label` / `type-label` | 16 / 19 | 600 |
| Page title | top-bar title / `type-title` | 18 / 24 | 500 |
| Section title | `h2` / `text-base font-semibold` | 16 / 22 | 600 |
| Card title | `CardTitle` | 16 / 22 | 600 |
| Note | `type-note` | 13 / 18 italic | 500 |
| Eyebrow | `type-headline` | 12 / 16 | 600 |
| Sidebar text | `.sidebar-text` | 12.6 / 18 | 500 / 600 |
| Sidebar meta | `.sidebar-meta` | 11.7 / 16 | 500 |
| Micro / badge | `text-xs` | 13 / 18 | 600 |
| Mono value | `font-mono text-xs` | 13 / 18 | 500 |
| Hero number | `text-lg font-medium` | 18 / 24 | 500 |

Rules:

- Page titles are 18 px. Do not use 24 px or 30 px page headings.
- Use `font-medium` for display numbers and titles, `font-semibold` for labels and emphasis.
  Never use `font-bold`.
- Use sentence case. All-caps is reserved for short brand lockups and is not a section-label
  device.
- Use `type-note` only for an actual note: security guidance, destructive consequences, or a
  non-obvious default. Do not put a note under every field.
- Machine-readable identifiers, paths, keys, SQL, and code use `font-mono`. UI prose does not.
- Use tabular numbers for counts and timings.

## 4. Geometry and layout

| Element | Value |
| --- | --- |
| Sidebar | 180 px (`w-(--sidebar-width)`, `--sidebar-width: 11.25rem`) |
| Collapsed sidebar rail | 56 px (`w-14`) |
| Content collections pane | 192 px (`w-48`) beside the 56 px icon rail on `/admin/content` |
| Top bar | 64 px (`h-16`) |
| Content padding | 32 px on large screens, 16–24 px below |
| Maximum content width | 1560 px (`max-w-[1560px]`) |
| Control radius | 8 px (`rounded-lg`) |
| Surface radius | 0; menus/popovers may use 10 px |
| Border width | 1 px |
| Standard field height | 52 px (`h-13`) |
| Large field height | 60 px (`h-15`) |
| Standard button height | 40 px (`h-10`) |
| Large button height | 60 px (`h-15`) |
| Compact button height | 32 px (`h-8`) |
| Icon button | 40 px (`size-10`) |
| Section padding | 16 px |
| Form column gap | 32 px |
| Form row gap | 24 px |

Shell composition:

- `AdminTemplate` is the authenticated shell. It is mounted once by the dynamic
  route layout (`src/app/[[...segments]]/layout.tsx` through `AdminShell`), not by
  individual pages. The sidebar, top bar, and their state persist across admin
  navigation. It has a 180 px white sidebar, a 64 px white top
  bar, a gray canvas with 32 px padding, and a 256 px white right workspace-tools panel on
  large screens. The right panel provides AI-assistant status, record import/export, and schema export;
  Content replaces it with collection-specific controls.
- When the sidebar is collapsed it becomes a 56 px icon rail that keeps the logo, navigation
  icons, and account menu visible. Icon-only rows use `title` and `aria-label` for their label.
- On `/admin/content`, the global navigation uses that 56 px rail and collections occupy the
  adjacent 192 px pane. The records canvas uses the remaining workspace width without a second
  in-page collection sidebar. The collections pane and the right workspace panel reserve their
  final desktop widths in the first render; do not mount them from a client effect, which would
  shift the records canvas after paint.
- The sidebar has 8 px horizontal padding, 36 px navigation rows, and 12 px sentence-case
  section labels. The content wrapper is `w-full` so rows and the active background fill the
  rail up to that padding instead of leaving an unused strip on the right. Navigation labels
  use the `.sidebar-text` utility (12.6 px) and inherit the row's muted or foreground color and
  500/600 weight. Secondary sidebar text uses `.sidebar-meta`: 11.7 px, muted. The active row
  uses `--muted` and semibold text.
- The top bar holds the mobile navigation trigger, sidebar collapse, breadcrumb, the current
  page's action icons, and the theme toggle. It does not repeat the page title or carry status
  badges.
- The right workspace-tools panel remains visible alongside authenticated admin pages on large
  screens. The assistant views in both the workspace panel and the Content page's right sidebar
  use a compact title/status header, centered welcome state, and bottom-anchored composer. The
  composer remains disabled and both panels must clearly state that no model calls are sent until
  an AI runtime is connected. Use the `--assistant-sidebar` token for the white panel background;
  Data tools remain available from the workspace panel header.
- Page actions are dynamic. Each route portals its action icons into the top-bar slot immediately
  before the theme toggle; the slot is empty on routes without actions. Pages never add a local
  page-title row, hero, eyebrow, or page-action row in the content area. Never reintroduce a
  page-header component.
- The account menu lives in the sidebar footer and opens upward.
- Main content is capped at 1560 px and centered. Pages use the `app-page` utility for a
  consistent 24 px vertical rhythm.
- The `/admin` entry point redirects to Data Studio at `/admin/data`. The Content page uses a
  200 px collection rail inside the page; it is navigation, not a second work column, and
  collapses to a `Collections` disclosure on narrow screens.
- Auth and setup pages are full-screen gray surfaces. The active login is a split screen;
  forgot/reset and blocked-access pages use the flat gray `AuthShell` surface. Public pages
  use the same gray base and control hierarchy.

## 5. Components

### Buttons

- Default: black fill, white text, 40 px tall, 8 px radius, 16 px horizontal padding.
- Outline: white control fill, 1 px `--border`, foreground text. Hover uses `--muted`.
- Secondary: neutral fill for selected filters and toggles.
- Ghost: text/icon actions only; hover uses `--muted`.
- Destructive: tinted red surface with red text. A destructive action inside a confirmation
  dialog uses `variant="destructive"`. Do not use solid red for normal buttons.
- Icon buttons are 40 px with a visible `aria-label` and, when useful, a tooltip.
- Never add page-level shadows to buttons. Focus is the shared 2 px outline with 2 px offset.

### Page actions

- Page actions live in the top bar, immediately before the theme toggle. Use `PageActionsPortal`
  with the shared `PageActions` menu; do not create a page-level action row.
- A single action is an icon-only button with an accessible name. Multiple actions use the shared
  `PageActions` menu. Page-specific icon buttons, such as **Access sections**, may sit beside the
  menu in the same slot.
- The slot is route-owned: the current page mounts its actions and the previous page's actions
  disappear on navigation. Do not duplicate the action set in the page body.

### Fields

- Inputs and selects are 52 px tall by default; textareas use a 160 px minimum height. Inputs,
  select triggers, checkboxes, radios, switches, small buttons, badges, tabs, and chips have a
  `--control` white surface, 1 px border, and 8 px radius. Textareas and editors taller than a
  field use the gray background and keep only a 1 px field boundary.
- Focus is a 1 px black border plus a soft black shadow:
  `focus-visible:border-ring focus-visible:shadow-[0_0_16px_-8px_var(--ring)]`. Do not use a
  colored outer ring on fields.
- Placeholders are never used on a field that has a visible label, an `aria-label`, or a bound
  `id`. The shared `Input`, `Textarea`, and `SelectValue` primitives suppress them. Search fields
  without a visible label may keep a short hint.
- Labels are 16 px semibold. Keep the label and control in a 12 px vertical stack using `grid gap-3`; the label's `m-0` overrides `space-y-*` margins.
- Do not render helper text, hint text, descriptions, or notes under a field. Keep validation
  messages and destructive consequences.
- Form grids use two columns at `sm` and larger, 32 px column gap, 24 px row gap. Long text fields
  span both columns.

### Surfaces and sections

- Sidebars, the top bar, and menus are the only large white surfaces. They use a 1 px border
  and no shadow/elevation. Everything in the content area remains flat gray: page, sections,
  panels, tables, drawers, and dialogs.
- Group content with spacing and 1 px rules. Do not wrap a section in a rounded border just to
  create a card.
- Use `--surface-subtle` for table headers, footers, inset wells, and hover states.
- Do not use gradients, glass effects, lift-on-hover, or colored borders except for semantic
  warning/error states.
- Non-blocking notices use the shared `Notice` primitive: a gray surface, a 4 px black left
  border, and a black icon. Reserve red tints for destructive consequences and failed
  operations. Do not use amber-tinted cards for ordinary guidance.

### Tables

- Table text is 14 px; headers are 13 px semibold muted on `--surface-subtle`, 44 px tall.
  `/admin/apps` is the documented exception: its table headers use the white `bg-control`
  surface while the table borders and row rules stay unchanged.
- Rows are 44 px tall with 1 px bottom borders and a subtle hover. Selected rows use `--muted`.
- Every table sits directly on the gray working area. There is no white table card, outer
  border, radius, or elevation. Body rows are separated by 1 px horizontal rules; header cells
  are separated by 1 px vertical rules. `.app-page table` and the shared `Table` primitive
  enforce this.
- The Content records table and the Flows list use the same flat gray surface, header rules, and
  row lines as every other table.
- Cells use 12 px horizontal padding. Actions are right-aligned.
- Identifiers use `font-mono text-xs`. Do not use 10 px or 11 px text in tables.
- Empty states use the shared `EmptyState` primitive with a 48 px icon well, a 16 px semibold
  title, and at most one short action. No description.

### Section navigation and drawers

- Do not use tab bars in the admin workspace. Page sections and policy sections use a sidebar
  list instead.
- Page sections open in the shared `SectionDrawer`: a left sheet, at most 360 px wide, with
  40 px navigation rows, an icon, and an optional count badge. Do not add descriptions.
- A sheet with multiple sections uses a persistent 170 px vertical section rail on desktop and a
  single section `Select` on narrow screens. Do not render a horizontal tab strip inside a sheet.
- When a page would otherwise have two working columns, keep the primary content full width and
  move the secondary column into a `SideDrawer` or `Sheet`. The drawer is opened from an
  icon-only trigger with an accessible name.
- The Content page is the documented exception: it has a persistent 200 px collection rail on
  `lg` and wider. It is navigation, not a second work column; the records table remains the
  only work surface. Below `lg`, the rail collapses to a `Collections` disclosure above the
  page content.
- The access page role list and media details remain drawers, not permanent second columns.

### Flow canvas

The flow builder uses the same flat gray rule as the rest of the app. Flow nodes
use the `.flow-card` class for a gray surface and `.flow-card-selected` for the
selected state; the fixed editor and logs surfaces use `.flow-panel`. Do not add
elevation or apply those classes to ordinary admin surfaces.

- The navbar pencil toggles edit mode. Card edit and step-menu controls are hidden
  until edit mode is active.
- Trigger cards show an Active/Inactive dropdown and the trigger summary.
- Operation cards show the operation type, name, and the two most useful settings.
- Resolve is the foreground check port; reject is the muted gray X port. The
  adjacent plus buttons add and connect the next step.
- The inspector is a fixed right drawer below the top bar, with a scrim. It uses a
  vertical Flow Setup / Trigger Setup rail and a black check to save and close.
- Logs use a fixed right drawer below the top bar, grouped by date, with a
  failed-only filter and an AI Assistant footer that returns to the workspace rail.
- Every flows overlay is a right-side drawer: the create wizard, the operation
  palette, the icon picker, the webhook secret, and destructive confirmations.
  Do not use centered dialogs or popovers on `/admin/flows`.
- Flows use the neutral palette only: black, gray, and white. Status badges use
  text plus a neutral badge, and red (`--destructive`) is reserved for delete
  actions and their confirmation.
- Do not turn a drawer into a step wizard. A drawer is one editable surface with
  a persistent Save action; section rails only switch sections and never show a
  Continue/Next button. Do not label sections as steps.
- Drawer section rails have no item icons or per-item chevrons. Omit a redundant
  Cancel button from the rail; the bordered close icon in the drawer navbar is
  the cancel affordance.
- Drawers do not use a separate footer bar. Keep primary actions in the navbar
  or at the end of the body content.
- Keep drawer navbars compact: `px-4 py-2.5`, a 32 px icon well, and a
  `text-xs` title. The flows create drawer rail is 198 px (10% narrower than the
  220 px baseline).
- In the flows create drawer, the section rail, working area, notes, and option
  rows use the gray base. Only input-height controls (inputs, selects,
  checkboxes, small buttons) use `bg-control` white.
- Drawer forms are single-column and full width. Do not use two-column form
  grids; inputs, selects, pickers, option cards, and the operation palette each
  span the working width.
- Collection checklists use one full-width card per collection. Do not group the
  collection rows inside a single bordered container. Collection cards are at
  least 48 px tall, and the list may scroll up to 384 px.
- Event triggers use a trigger summary card with a text Change action, then
  full-width cards for event type, collections, and events. Show selected counts
  next to the Collections and Events labels. Do not add descriptive copy.
- Event option cards are compact single-line rows: checkbox, event name, and the
  `items.*` key. Keep them shorter than the collection cards.
- A flows empty state is not a card. Do not give it a background, border, or
  elevation; render the icon, copy, and action directly on the canvas.

### Content collection rail

- Use the shared `ContentSidebar` for the collection rail. Do not build a page-specific
  collection drawer or a horizontal collection tab strip.
- Data Studio fields use a single-column list of full-width gray rows. Each row has a drag
  handle, a monospaced field label with its interface, key/hidden indicators, and an overflow
  menu for field actions. Only the row controls use `bg-control`.
- The rail is white shell chrome with a 1 px border, no shadow, sticky at 24 px on desktop. It has a
  `Collections` header with a count badge, search field, 40 px collection rows, and a footer
  action for creating a collection.
- Collection rows use a small icon well, the collection label, and a compact item-count badge.
  The active row uses `--muted` and semibold text. Keep the machine name in the row title or in
  the collection card, not as a second line in the rail.

### Dialogs

- Every modal is a right-side sidebar. The shared `DialogContent` renders as a full-height right
  sheet; do not override it back to a centered dialog.
- The sidebar has one close control in the header (`X`) and one primary action (`Save`, `Create`,
  `Import`, `Delete`). Do not render `Cancel` or `Close` in the footer.
- Titles are 18 px medium. Do not add a description, subtitle, or helper copy.
- Footers are inset with a 1 px top border and `--surface-subtle`, with the single primary action
  on the right. A second action is allowed only when the workflow genuinely requires it.
- Destructive confirmations must name the object and may state that the action cannot be undone.
- Use the shared `useConfirm` hook from `@/components/app/ConfirmDialog` for confirmations;
  render its `dialog` once per page and `await confirm({...})` before the action. Do not call
  `window.confirm` in application code.
- Long sidebars scroll with `app-scrollbar`; the close button stays at the top right.

### Sheets

- Use the shared `Sheet` primitives for contextual editors that should stay
  attached to the page, such as a collection policy. `Dialog` also renders as a
  right sidebar, so every modal follows the same one-close/one-primary-action rule.
- A sheet enters from the right by default, is full height, and is at most 600 px
  wide (`max-w-[600px]`). Use `side="left"` for a section or list drawer. A policy
  editor may use 760 px so the 170 px section rail fits beside the form. The sheet
  has a 1 px boundary, a 24 px body/header/footer inset, no shadow, and the shared
  overlay scrim. It does not repeat the page title or page header.
- The header has an 18 px medium title, an optional badge, and a 40 px close icon
  at the top right with a visible accessible name. Do not add a description.
- The body is the only scrolling region and uses `app-scrollbar`. The footer is
  inset with a 1 px top border and `--surface-subtle`; it carries the single primary
  action on the right. Do not add Cancel or Close to the footer; the header `X` is
  the close control. On narrow widths the footer stacks with the primary action first.
- Rule editors group conditions into bordered inset cards. Use compact selects
  and inputs and keep labels selective. Do not add type notes or helper copy.
- An inherited policy is read-only. Show a `Notice` that names the parent role
  and offer a single **Override** action. Do not silently edit an
  inherited policy or imply that clearing a direct policy is the same as an empty
  direct policy.
- Field access uses a checklist. "Select all fields" maps to `["*"]`; an empty
  list means the primary key only. Show required, hidden, and read-only metadata
  as badges, not as extra prose.
- Validation and presets sections are only rendered for create and update actions.

### Badges and status

- Badges are 24 px tall, 13 px semibold, 6 px radius, and use outline or a semantic tint.
- Status is communicated by text plus a semantic badge, not color alone. Success is green,
  attention amber, error red, inactive neutral.
- Do not create custom pill colors outside the badge variants.

### Menus and tooltips

- Menus use `bg-menu` (white in light, `#161b22` in dark) with a 1 px boundary, 4 px padding,
  and a 36 px minimum row height. They have no shadow or elevation.
- Tooltips use the inverted surface, 13 px text, 8 px radius, and a 300 ms delay.
- Focus and hover states use `--muted`/`--accent`; no colored highlights.

### Empty states

- Use `EmptyState` for a full empty region. It is a flat gray region with no card, a 48 px icon
  well, a 16 px semibold title, and optional actions.
- The Content records table and the Flows list render their empty state directly on the gray
  canvas, matching the flat table surface.
- Use an inline empty state inside a table or editor for a smaller region.
- Do not use emoji, illustrations, or decorative gradients.

## 6. Page composition

Primary workspace pages use the top-bar breadcrumb as their page identity and start with content:

```tsx
<div className="app-page">
  <PageActionsPortal>
    <PageActions
      items={[{ label: "Refresh", icon: <RefreshCw />, onSelect: refresh }]}
    />
  </PageActionsPortal>
  {/* page sections, 24 px apart via app-page */}
</div>
```

- There is no page-header component. Do not restore, recreate, or rename `PageHeader` on any
  page. The breadcrumb and top-bar title are the page identity.
- Create user uses the full content width: identity and credentials on the left, access and
  security guidance on the right. Do not cap it with `max-w-3xl`; the account form is not a
  narrow dialog.
- Pages start with working content. Do not add a local title block, eyebrow, hero, subtitle, or
  description.
- Actions live in the top-bar action slot. `PageActions` renders a single action as an icon
  button and multiple items as the shared overflow menu. Page-specific icon buttons may sit
  beside it. Do not place text buttons in the working area header.
- Metadata such as an API endpoint or database path goes in a `font-mono text-xs` line or an inset
  panel, not in a hero card.
- Profile & API keys is a self-service page. Show the account, role and policy boundary, then
  the user's keys. A key secret is displayed once in a dialog with a copy action; never render a
  secret in the list or in a toast. Use the profile's current role for new keys, not a role picker.
- Start content immediately; do not add `mt-4`/`mt-5` when `app-page` already provides the gap.
- Content overview is a collection browser, not a dashboard. Use a single-column row list (no 3-column grid, no white cards or elevation) with label,
  machine name, item count, and collection state. Do not add aggregate stat cards, an API-mode
  summary, or a second collection list.

## 7. Auth, setup, and public pages

- `login_default` is the active split-screen login. The left half is the gray sign-in surface:
  brand mark and name, a 380 px form column, selective labels, one black primary action, optional
  social buttons, and a small private-by-default/signed-out footer. The right half is the
  configurable workspace panel and is hidden below the `lg` breakpoint.
- The right panel may be a solid color, a two-stop gradient, or a project image with an optional
  color overlay. It carries only the domain badge; do not put form fields or explanatory copy
  there. Image previews are project-local public paths, never remote URLs.
- Login branding, the right panel, and GitHub/Google social buttons are configured from the
  desktop app only. The web admin has no login customization screen. Non-secret settings live in
  `data/settings/login.json`; OAuth client secrets live in the gitignored
  `data/settings/login.secrets.json` and are never passed to the login view.
- Social buttons appear only when a provider is enabled and has a client ID and secret. Provider
  errors use fixed `login_error` enum copy; do not render arbitrary redirect text. Keep the
  forgot-password link conditional on the level configuration.
- `AuthShell` still owns forgot/reset password, blocked-access, and alternate login views. It is
  a full-screen gray surface with a 440 px form column, brand mark, title, and the
  private-by-default footer. It does not render a description or a white card.
- Auth fields use the same 52 px `bg-control` inputs, 16 px semibold labels, and 8 px control
  radius as the admin workspace. Login may use a 44 px brand mark and the standard 40 px
  primary button.
- The setup wizard uses a 3xl max-width flat gray section. Steps use a neutral track; the active
  step is black, not blue. Do not add confetti, gradients, or rainbow colors.
- Public pages use the neutral gray canvas and black primary actions. They do not use the admin
  sidebar or top bar, and they do not introduce white cards.
- Printable report/site views are content documents, not app chrome; they may use white paper.
- Error pages use the same flat gray hierarchy and sentence-case copy. Do not use 30 px status
  headings.

## 8. Dark mode

- Dark mode uses the same hierarchy: dark gray canvas, dark gray content surfaces, `#161b22`
  chrome and menu surfaces, light foreground, and a light primary action.
- Do not add dark-only accent colors. Semantic colors remain green/amber/red with the same
  meaning.
- Check focus outlines and field borders in dark mode; both must remain visible.
- The theme toggle lives in the top bar. Persist the preference through `next-themes`.

## 9. Accessibility

- Every icon-only button needs `aria-label` and a tooltip when the icon is not universally
  understood.
- Keyboard focus is always visible: 2 px outline, 2 px offset, `--ring`.
- Inputs, selects, and textareas use `Label` with a matching `htmlFor`.
- Do not rely on color alone for status, validation, or selection.
- Dialog titles must be announced. Do not rely on a description; destructive
  confirmations may state the consequence in the body.
- Keep text contrast at or above WCAG AA for the token pairings in section 2.

## 10. Enforcement

`npm run styles:check` scans source for the most common regressions:

- raw hex colors in TSX (the Scalar reference theme is the documented exception)
- Tailwind palette colors
- arbitrary text sizes, radii, tracking, and page-level shadows
- `font-bold`, `bg-white`, `text-black`, `border-border/…`, `divide-border/…`, `ring-*`
- page roots that miss `app-page` in the authenticated admin modules
- required tokens and shell geometry in `globals.css` and `AdminTemplate`
- no duplicate page title in the top bar
- no `PageHeader` references and no recreated page-header component
- multi-word literal button labels
- a centered `DialogContent`; dialogs must render as right sidebars
- `Cancel` or `Close` inside a `DialogFooter`
- labelled-field placeholders that bypass the shared suppression
- white table surfaces, row rules, and header dividers that leave the canvas colour
- the shared sheet/side-drawer geometry and the policy editor's inherited/override contract
- the Content page's shared collection rail and Data Studio's collection and schema surfaces
- the split login surface, its social/error hooks, and the `AuthShell` fallback for reset pages
- native `window.confirm` calls
- legacy stylesheets and inline `<style>` blocks

The check is intentionally narrow. It does not replace review. A reviewer should still inspect
the rendered app at 1280 px, 1440 px, and 390 px.

## 11. Change checklist

- [ ] The page uses `app-page` and the top-bar breadcrumb/title, or the appropriate
      auth/setup/public surface. There is no `PageHeader` or local page-title block.
- [ ] No duplicate page title in the top bar.
- [ ] No raw palette colors, hex colors, arbitrary type sizes, or arbitrary radii.
- [ ] Fields use `Input`/`Select`/`Textarea` and the shared focus treatment.
- [ ] Buttons use the shared variants and a single-word label.
- [ ] Page actions are icon-only or use the `PageActions` menu.
- [ ] Large surfaces are flat gray with no card, no elevation, and no outer radius.
- [ ] No admin tab bars; sections use a drawer or vertical rail.
- [ ] Two-column work areas use a drawer for the secondary column, except the content module
      collection rail.
- [ ] `/admin` redirects to Data Studio; Content retains its collection rail and records table.
- [ ] Login keeps the split surface, conditional social/forgot controls, and no client secrets.
- [ ] Sheets use the shared primitive, the correct side, and the inset footer.
- [ ] Inherited policies are read-only and expose the override action.
- [ ] Labels are selective; there is no description, helper text, or note.
- [ ] Labelled fields have no placeholder.
- [ ] Tables sit directly on the gray canvas and use both row and header rules.
- [ ] Every modal is a right sidebar with one close control and one primary action.
- [ ] Icon-only buttons have labels and tooltips.
- [ ] Light and dark mode both render correctly.
- [ ] `npm run typecheck` passes.
- [ ] `npm run styles:check` passes.
- [ ] `npm run lint` passes.
- [ ] `npm run build` passes.
