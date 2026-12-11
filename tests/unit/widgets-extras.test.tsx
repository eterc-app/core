import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
import { normalize_widgets, render_widgets } from "@/modules/app_runtime/widgets";
import type { AppQueryResult } from "@/modules/cms/cms-apps";
import type { CmsPrincipal } from "@/modules/cms/cms-types";

const principal: CmsPrincipal = {
  kind: "user",
  user_id: 1,
  portal_user_id: null,
  user_email: "admin@example.test",
  user_username: "admin",
  api_key_id: null,
  label: "Admin",
  role: {
    id: 1,
    user_level_id: 1,
    name: "Admin",
    slug: "admin",
    description: "",
    app_access: true,
    api_access: true,
    admin_access: true,
    is_system: true,
    parent_role_id: null,
    created_at: 0,
    updated_at: 0,
  },
};

const orders: AppQueryResult = {
  query: {
    id: "q1",
    app_id: "app1",
    page_id: "page1",
    name: "orders",
    type: "collection",
    config: { collection: "orders", limit: 10 },
    run_on: "page_load",
    cache_ttl: 0,
    roles: [],
    created_at: 0,
    updated_at: 0,
  },
  rows: [
    { id: 1, customer: "Ada", amount: 10 },
    { id: 2, customer: "Grace", amount: 25 },
  ],
  total: 2,
  count: 2,
  record: null,
  fields: ["customer", "amount"],
};

function render(widgets: unknown, scope: Record<string, unknown> = {}) {
  return renderToStaticMarkup(
    <div>
      {render_widgets({
        widgets: normalize_widgets(widgets),
        principal,
        scope,
        queries: { orders },
        reports: {},
        appSlug: "app",
        pageSlug: "page",
        basePath: "/app/app",
        apiBase: "/api/xhr/app_runtime",
        csrfToken: "",
        layout: true,
      })}
    </div>
  );
}

describe("widget extras", () => {
  it("renders nested freeform containers with their own children", () => {
    const html = render([
      {
        id: "container-1",
        type: "container",
        props: {
          widgets: [
            {
              id: "heading-1",
              type: "heading",
              props: { text: "Nested heading", level: 2 },
            },
          ],
        },
        roles: [],
        events: {},
        visibility: null,
        layout: { x: 0, y: 0, w: 12, h: 2 },
      },
    ]);
    expect(html).toContain("Nested heading");
    expect(html).toContain("app-canvas");
    expect(html).toContain("canvas-widget");
  });

  it("resolves per-row query table column templates", () => {
    const html = render(
      [
        {
          id: "table-1",
          type: "query_table",
          props: {
            query: "orders",
            columns: [
              { field: "customer", label: "Customer" },
              {
                field: "amount",
                label: "Amount",
                template: "{{ data.currency }} {{ row.amount }}",
              },
            ],
          },
          roles: [],
          events: {},
          visibility: null,
          layout: {},
        },
      ],
      { data: { currency: "USD" } }
    );
    expect(html).toContain("Ada");
    expect(html).toContain("USD 10");
    expect(html).toContain("USD 25");
    expect(html).toContain("Amount");
  });

  it("resolves bindings in event actions", () => {
    const html = render(
      [
        {
          id: "button-1",
          type: "button",
          props: { label: "Open", href: "" },
          roles: [],
          events: {
            onClick: { type: "url", url: "{{ data.url }}" },
          },
          visibility: null,
          layout: {},
        },
      ],
      { data: { url: "/target" } }
    );
    expect(html).toContain("Open");
  });
});
