# ADR 0001: Runtime metadata app layer

## Decision

Apps, pages, menus, role access, queries, widgets, actions and revisions are stored as runtime metadata in `cms_*` tables and rendered by registered project code.

## Consequences

- Metadata is inspectable and exportable as JSON.
- No executable code is stored in the database.
- Custom pages and widgets live in `src/extensions` and are reviewed like normal code.
- Built-in widgets and page types remain available without code.

# ADR 0002: Portal authentication

## Decision

Portal users live in `cms_portal_users`, separate from administrators. Sessions are server-side rows referenced by an HTTP-only cookie. Portal roles cannot have `admin_access`.

## Consequences

- Staff and portal identity cannot be confused.
- Sessions can be revoked centrally.
- Row rules use `$portal.*` and `$portal.link.*`.
- Invitations, resets, lockout and rate limits apply without touching administrator login.

# ADR 0003: Durable workflow waits

## Decision

A flow run can enter `waiting`. The current operation, outputs, trigger payload and next resolve/reject targets are stored in `cms_flow_wait_states`. Approval tasks live in `cms_flow_tasks`.

## Consequences

- Approval and timer pauses survive process restarts.
- Resuming continues the same run log.
- Tasks can be role-, user- or portal-assigned.
- A task decision resumes at the resolve or reject branch.

# ADR 0004: Metadata export

## Decision

Apps export to deterministic versioned JSON through `export_app()`. Workspace exports include collections, roles, apps, reports, print formats, site pages and optionally records.

## Consequences

- Metadata is Git-friendly.
- Imports are validated with Zod.
- Generated TypeScript types can be produced from collection metadata with `npm run generate:types`.
