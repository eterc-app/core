# Website builder

`/admin/website` is a visual page editor. Pages are built from widgets; the JSON
document is the storage format and is produced and validated by the system.

The editor is [Puck](https://puckeditor.com) (`@puckeditor/core`, MIT), embedded
as a React component. Puck supplies the canvas, drag/drop, outline, undo/redo,
viewports, and fields panel. The starter supplies the widget library, theme,
media picker, CMS bindings, publishing, revisions, and persistence.

## Architecture

| Layer | Location | Responsibility |
| --- | --- | --- |
| Document contract | `src/modules/site/puck/data.ts` | Versioned `SiteDocument` union, legacy conversion, validation, runtime hydration. |
| Widgets | `src/modules/site/puck/components/` | Pure React widgets: layout, basic, media, marketing, dynamic, forms, site chrome. |
| Fields | `src/modules/site/puck/fields/` | Media picker, link picker, collection picker, responsive style fields. |
| Editor config | `src/modules/site/puck/config.tsx` | Puck component config, categories, fields, defaults. |
| Render config | `src/modules/site/puck/render-config.tsx` | Server-only config; converts Puck slot arrays into React nodes. |
| Editor | `src/modules/site/puck/editor.tsx` | Client-only Puck wrapper; SSR disabled; CMS shell theming. |
| Public renderer | `src/modules/site/puck/render.tsx` | Server render via `@puckeditor/core/rsc`, theme CSS, site header/footer, dynamic lists. |
| Screen | `src/modules/cms_admin/views/website.tsx` | Page list, site settings, save/publish, revisions, legacy fallback. |
| Storage | `src/modules/site/site-store.ts` | Normalizes documents on read/write and snapshots published revisions. |

`src/modules/site/render.tsx`, `blocks.ts`, and `SiteBuilder.tsx` remain for
legacy pages and rollback. They are not used for new Puck pages.

## Stored document

Puck pages are stored in the existing `cms_site_pages.blocks` column as a
versioned wrapper:

```json
{
  "version": 2,
  "engine": "puck",
  "data": {
    "root": { "props": {} },
    "content": [
      {
        "type": "Section",
        "props": {
          "id": "section-…",
          "background": "var(--site-bg)",
          "content": [
            { "type": "Hero", "props": { "id": "hero-…", "heading": "…" } }
          ]
        }
      }
    ]
  }
}
```

- `version` is `1` for legacy block arrays and `2` for Puck documents.
- `engine` is `blocks` or `puck`. Legacy arrays without a wrapper are read as
  `blocks`.
- `published_blocks` stores the same wrapper at publish time, so publishing and
  reverting do not need a schema change.
- `cms_site_revisions.blocks` stores the same wrapper for revision restore.
- Unknown props are preserved on read. Unknown component types are rejected on
  save so the renderer can never receive an unregistered component.

### Validation

- Document size: 2 MB.
- Custom CSS: 10 KB per widget; global CSS: 50 KB.
- Repeater items: 200 per array.
- HTML is sanitized on render (`sanitize_site_html`).
- Links allow `http`, `https`, `mailto`, `/`, and `#`.
- Video embeds allow YouTube, Vimeo, and direct MP4/WebM/OGG URLs.
- Unknown component types fail validation with a page-level error.

## Full-site editor layout

`/admin/website` opens on a **page overview** in the working area. It shows every
page as a card with title, path, status and an Open action. Selecting a card
opens that page in the full-site editor; the New card creates another page.
The **Pages** button in the editor toolbar returns to the overview.

The route is immersive. The main CMS navigation sidebar stays available; the
right workspace rail and the page's outer padding are removed so the editor gets
the remaining viewport:

- **Main sidebar** — the normal Eterc navigation, collapsible via the top bar.
- **Page overview** — all pages, selection, and New.
- **Top toolbar** — Pages, page title, New, publish status, Page settings, Save, Publish, and a back link to the workspace.
- **Puck left panel** — Blocks / Outline, the Elementor-style widget rail.
- **Canvas** — the site at desktop, tablet or mobile width.
- **Puck right panel** — Content and Style fields for the selected element.

Site settings (name, logo, theme, navigation, footer) live in **Page actions →
Settings** so the working area stays focused on pages.

The site's main header and footer can be made from `Header` and `Footer`
elements; when present, the public renderer does not add the settings-driven
header/footer again.

## Starter site

`site_seed_starter` creates a complete five-page website where every part is an
element:

| Page | Elements |
| --- | --- |
| Home | Header, Hero, Features, Stats, Testimonial, CTA, Footer |
| About | Header, Heading, Rich text, Team, CTA, Footer |
| Services | Header, Features, Pricing, FAQ, CTA, Footer |
| Blog | Header, Heading, Rich text, Post list, Footer |
| Contact | Header, Heading, Rich text, Form, Footer |

Open **Page actions → Starter** on `/admin/website`. Existing page paths are
skipped, so it is safe to run again. The navigation links point at
`/site/...` and the site name is replaced throughout.

## Editing flow

1. On the page overview, select a page card or create a new page.
2. Drag a widget from the Layout/Basic/Media/Marketing/Dynamic/Forms/Site panels.
3. Select a widget on the canvas or in the outline; edit Content and Style fields.
4. Switch Desktop/Tablet/Mobile to preview the responsive result.
5. Use **Save** for the draft and **Publish** to snapshot it.
6. **Page** opens title, path, SEO, dynamic collection, locale, and schedule settings.
7. **Revision history** below the canvas restores a published snapshot.

Legacy pages open in the old `SiteBuilder` with an **Upgrade** action that
converts them to a Puck document through `site_page_convert_legacy`.

## Widgets

| Category | Widgets |
| --- | --- |
| Layout | Section, Columns, Grid, Spacer, Divider |
| Basic | Heading, Rich text, Image, Button, Icon, List, Quote, HTML |
| Media | Gallery, Video, Icon box |
| Marketing | Hero, Call to action, Feature grid, Stats, Testimonial, FAQ, Tabs, Pricing, Team, Logo cloud |
| Dynamic | Collection list, Collection detail, Post list, Search, Breadcrumbs |
| Forms | Form, Newsletter |
| Site | Header, Footer |

Every widget accepts a Style object: padding (desktop/tablet/mobile), margin,
background, color, font size (desktop/tablet/mobile), weight, line height,
letter spacing, alignment, border, radius, shadow, max width, opacity, hide-on
breakpoints, custom class, and scoped custom CSS.

## Theming

`cms_site_settings.theme` feeds CSS variables used by the widgets:

```
--site-primary, --site-accent, --site-bg, --site-text, --site-font,
--site-radius, --site-container, --site-space, --site-font-scale,
--site-heading-font, --site-body-font, --site-button-radius
```

The editor chrome is themed separately (`src/modules/site/puck/editor.css`) so
it follows the CMS design system: gray surfaces, white input-height controls,
1 px borders, no shadows. The canvas is customer content and keeps the site
theme.

## Adding a widget

1. Add the component to `src/modules/site/puck/components/` and export it from
   `components/index.ts` with a label, category, and default props.
2. Add the type to `PUCK_COMPONENT_TYPES` in `data.ts`.
3. Add the field map to `fieldsByComponent` in `config.tsx`.
4. If it needs runtime data, add its name to `DYNAMIC_COMPONENTS` and read
   `__runtime` in the component.
5. Add a unit test for its document shape and a Playwright assertion if it is
   part of the smoke path.

## Rollback

Set `SITE_BUILDER_ENGINE=blocks` to keep new pages on the legacy editor. Existing
documents are never rewritten automatically; the legacy array format remains
readable by `SitePageView` and `SiteBuilder`.
