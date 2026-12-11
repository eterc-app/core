import type { TemplateManifest } from "../installer";

const repScope = (field: string) => ({
  match: "all" as const,
  conditions: [{ field, operator: "_eq" as const, value: "$user.link.id" }],
});

export const crmTemplate: TemplateManifest = {
  id: "crm",
  name: "Sales CRM",
  description:
    "Leads, accounts, contacts, deals, pipeline stages, activities, quotes and owner-scoped access.",
  category: "Sales",
  version: "1.0.0",
  schema_version: 2,
  icon: "contact",
  collections: [
    {
      name: "crm_accounts",
      label: "Accounts",
      icon: "building-2",
      display_template: "{{ name }}",
      fields: [
        { name: "name", type: "string", required: true },
        { name: "industry", type: "string" },
        { name: "website", type: "string", interface: "url" },
        { name: "owner_id", type: "integer" },
      ],
    },
    {
      name: "crm_contacts",
      label: "Contacts",
      icon: "user-round",
      display_template: "{{ name }}",
      fields: [
        {
          name: "account_id",
          type: "relation",
          interface: "many_to_one",
          options: { relatedCollection: "crm_accounts" },
        },
        { name: "name", type: "string", required: true },
        { name: "email", type: "string", interface: "email" },
        { name: "phone", type: "string", interface: "phone" },
        { name: "title", type: "string" },
      ],
    },
    {
      name: "crm_leads",
      label: "Leads",
      icon: "sparkles",
      display_template: "{{ name }}",
      fields: [
        { name: "name", type: "string", required: true },
        { name: "company", type: "string" },
        { name: "email", type: "string", interface: "email" },
        { name: "phone", type: "string", interface: "phone" },
        {
          name: "source",
          type: "select",
          interface: "dropdown",
          options: {
            choices: [
              { text: "Website", value: "website" },
              { text: "Referral", value: "referral" },
              { text: "Event", value: "event" },
              { text: "Outbound", value: "outbound" },
            ],
          },
        },
        {
          name: "status",
          type: "select",
          interface: "dropdown",
          options: {
            choices: [
              { text: "New", value: "new" },
              { text: "Contacted", value: "contacted" },
              { text: "Qualified", value: "qualified" },
              { text: "Converted", value: "converted" },
              { text: "Lost", value: "lost" },
            ],
          },
        },
        { name: "owner_id", type: "integer" },
        { name: "notes", type: "text", interface: "textarea" },
      ],
    },
    {
      name: "crm_deals",
      label: "Deals",
      icon: "target",
      display_template: "{{ name }}",
      fields: [
        { name: "name", type: "string", required: true },
        {
          name: "account_id",
          type: "relation",
          interface: "many_to_one",
          options: { relatedCollection: "crm_accounts" },
        },
        {
          name: "stage",
          type: "select",
          interface: "dropdown",
          required: true,
          options: {
            choices: [
              { text: "Qualification", value: "qualification" },
              { text: "Proposal", value: "proposal" },
              { text: "Negotiation", value: "negotiation" },
              { text: "Won", value: "won" },
              { text: "Lost", value: "lost" },
            ],
          },
        },
        { name: "amount", type: "decimal", interface: "currency" },
        { name: "probability", type: "integer", interface: "percent" },
        { name: "close_date", type: "datetime", interface: "datetime" },
        { name: "owner_id", type: "integer" },
        {
          name: "weighted_value",
          type: "alias",
          interface: "formula",
          options: {
            expression: "amount * probability / 100",
            outputType: "decimal",
          },
        },
      ],
    },
    {
      name: "crm_activities",
      label: "Activities",
      icon: "calendar-clock",
      fields: [
        { name: "subject", type: "string", required: true },
        {
          name: "type",
          type: "select",
          interface: "dropdown",
          options: {
            choices: [
              { text: "Call", value: "call" },
              { text: "Meeting", value: "meeting" },
              { text: "Task", value: "task" },
              { text: "Email", value: "email" },
            ],
          },
        },
        { name: "due_at", type: "datetime", interface: "datetime" },
        { name: "related_collection", type: "string" },
        { name: "related_id", type: "string" },
        { name: "notes", type: "text", interface: "textarea" },
        { name: "owner_id", type: "integer" },
        {
          name: "completed",
          type: "boolean",
          interface: "toggle",
        },
      ],
    },
    {
      name: "crm_quotes",
      label: "Quotes",
      icon: "file-text",
      display_template: "{{ quote_no }}",
      fields: [
        {
          name: "deal_id",
          type: "relation",
          interface: "many_to_one",
          options: { relatedCollection: "crm_deals" },
        },
        {
          name: "quote_no",
          type: "string",
          interface: "auto_number",
          readonly: true,
          options: { prefix: "QT-{YYYY}-", padding: 4, reset: "year" },
        },
        { name: "amount", type: "decimal", interface: "currency" },
        { name: "valid_until", type: "datetime", interface: "datetime" },
        {
          name: "status",
          type: "select",
          interface: "dropdown",
          options: {
            choices: [
              { text: "Draft", value: "draft" },
              { text: "Sent", value: "sent" },
              { text: "Approved", value: "approved" },
              { text: "Rejected", value: "rejected" },
            ],
          },
        },
      ],
    },
    {
      name: "crm_quote_lines",
      label: "Quote lines",
      icon: "list",
      fields: [
        {
          name: "quote_id",
          type: "relation",
          interface: "many_to_one",
          required: true,
          options: { relatedCollection: "crm_quotes", onDelete: "cascade" },
        },
        { name: "description", type: "string", required: true },
        { name: "quantity", type: "decimal", interface: "number" },
        { name: "unit_price", type: "decimal", interface: "currency" },
        {
          name: "line_total",
          type: "alias",
          interface: "formula",
          options: {
            expression: "quantity * unit_price",
            outputType: "decimal",
          },
        },
      ],
    },
  ],
  roles: [
    {
      name: "Sales rep",
      description: "Own leads, deals and activities.",
      permissions: [
        { collection: "crm_accounts", action: "read", fields: ["*"] },
        { collection: "crm_contacts", action: "read", fields: ["*"] },
        {
          collection: "crm_leads",
          action: "read",
          fields: ["*"],
          filter: repScope("owner_id"),
        },
        { collection: "crm_leads", action: "create", fields: ["*"] },
        {
          collection: "crm_leads",
          action: "update",
          fields: ["*"],
          filter: repScope("owner_id"),
        },
        {
          collection: "crm_deals",
          action: "read",
          fields: ["*"],
          filter: repScope("owner_id"),
        },
        { collection: "crm_deals", action: "create", fields: ["*"] },
        {
          collection: "crm_deals",
          action: "update",
          fields: ["*"],
          filter: repScope("owner_id"),
        },
        {
          collection: "crm_activities",
          action: "read",
          fields: ["*"],
          filter: repScope("owner_id"),
        },
        { collection: "crm_activities", action: "create", fields: ["*"] },
        {
          collection: "crm_activities",
          action: "update",
          fields: ["*"],
          filter: repScope("owner_id"),
        },
        { collection: "crm_quotes", action: "read", fields: ["*"] },
        { collection: "crm_quotes", action: "create", fields: ["*"] },
        { collection: "crm_quotes", action: "update", fields: ["*"] },
        { collection: "crm_quote_lines", action: "read", fields: ["*"] },
        { collection: "crm_quote_lines", action: "create", fields: ["*"] },
      ],
    },
    {
      name: "Sales manager",
      description: "Full pipeline visibility and quote approval.",
      permissions: [
        { collection: "crm_accounts", action: "read", fields: ["*"] },
        { collection: "crm_accounts", action: "create", fields: ["*"] },
        { collection: "crm_accounts", action: "update", fields: ["*"] },
        { collection: "crm_contacts", action: "read", fields: ["*"] },
        { collection: "crm_contacts", action: "create", fields: ["*"] },
        { collection: "crm_leads", action: "read", fields: ["*"] },
        { collection: "crm_leads", action: "update", fields: ["*"] },
        { collection: "crm_deals", action: "read", fields: ["*"] },
        { collection: "crm_deals", action: "create", fields: ["*"] },
        { collection: "crm_deals", action: "update", fields: ["*"] },
        { collection: "crm_activities", action: "read", fields: ["*"] },
        { collection: "crm_quotes", action: "read", fields: ["*"] },
        { collection: "crm_quotes", action: "update", fields: ["*"] },
        { collection: "crm_quote_lines", action: "read", fields: ["*"] },
      ],
    },
  ],
  apps: [
    {
      name: "CRM",
      slug: "crm",
      description: "Leads, accounts, deals, activities and quotes.",
      icon: "contact",
      pages: [
        {
          name: "Pipeline board",
          type: "custom",
          settings: { extension: "crm_pipeline" },
        },
        { name: "Pipeline", type: "list", collection: "crm_deals" },
        { name: "Deal", type: "detail", collection: "crm_deals" },
        { name: "New deal", type: "form", collection: "crm_deals" },
        { name: "Leads", type: "list", collection: "crm_leads" },
        { name: "Lead", type: "detail", collection: "crm_leads" },
        { name: "New lead", type: "form", collection: "crm_leads" },
        { name: "Accounts", type: "list", collection: "crm_accounts" },
        { name: "Account", type: "detail", collection: "crm_accounts" },
        { name: "New account", type: "form", collection: "crm_accounts" },
        { name: "Contacts", type: "list", collection: "crm_contacts" },
        { name: "Contact", type: "detail", collection: "crm_contacts" },
        { name: "New contact", type: "form", collection: "crm_contacts" },
        { name: "Activities", type: "list", collection: "crm_activities" },
        { name: "Activity", type: "detail", collection: "crm_activities" },
        { name: "New activity", type: "form", collection: "crm_activities" },
        { name: "Quotes", type: "list", collection: "crm_quotes" },
        { name: "Quote", type: "detail", collection: "crm_quotes" },
        { name: "New quote", type: "form", collection: "crm_quotes" },
        { name: "Quote lines", type: "list", collection: "crm_quote_lines" },
        { name: "New quote line", type: "form", collection: "crm_quote_lines" },
      ],
      menu: [
        { label: "Pipeline board", page: "Pipeline board" },
        { label: "Pipeline", page: "Pipeline" },
        { label: "Leads", page: "Leads" },
        { label: "Accounts", page: "Accounts" },
        { label: "Contacts", page: "Contacts" },
        { label: "Activities", page: "Activities" },
        { label: "Quotes", page: "Quotes" },
      ],
      access: [
        { role: "Sales rep", access: "edit" },
        { role: "Sales manager", access: "manage" },
      ],
    },
  ],
  reports: [
    {
      name: "Pipeline by stage",
      collection: "crm_deals",
      type: "bar",
      config: {
        group_by: "stage",
        aggregate: "sum",
        aggregate_field: "amount",
        limit: 1000,
      },
    },
    {
      name: "Forecast (weighted)",
      collection: "crm_deals",
      type: "number",
      config: {
        aggregate: "sum",
        aggregate_field: "weighted_value",
        filters: [{ field: "stage", operator: "_neq", value: "lost" }],
        limit: 2000,
      },
    },
    {
      name: "Leads by status",
      collection: "crm_leads",
      type: "bar",
      config: { group_by: "status", aggregate: "count", limit: 1000 },
    },
  ],
  prints: [
    {
      name: "Quote",
      collection: "crm_quotes",
      settings: { title: "Quote {{ quote_no }}" },
      body: `<article class="print-document">
  <header class="print-header">
    <div><p class="print-kicker">Quotation</p><h1>{{ quote_no }}</h1></div>
    <img class="print-qr" src="{{_qr}}" alt="QR code" />
  </header>
  <dl class="print-fields">{{_fields}}</dl>
  <footer class="print-footer">This quotation is valid until {{ valid_until }}.</footer>
</article>`,
    },
  ],
  flows: [
    {
      name: "CRM quote approval",
      description: "Send new quotes to the sales manager for approval.",
      trigger: "event",
      options: {
        type: "action",
        collections: ["crm_quotes"],
        actions: ["create"],
      },
      status: "active",
      operations: [
        {
          id: "approve",
          name: "Approve quote",
          key: "approval",
          type: "approval",
          options: {
            title: "Approve sales quote",
            description: "Review pricing and approve the quote.",
            assignee_kind: "role",
            assignee_role: "Sales manager",
            due_hours: 48,
            collection: "crm_quotes",
            key: "{{ $trigger.key }}",
          },
          resolve: "accept",
          reject: null,
        },
        {
          id: "accept",
          name: "Mark approved",
          key: "approved",
          type: "item-update",
          options: {
            collection: "crm_quotes",
            key: "{{ $trigger.key }}",
            payload: { status: "approved" },
          },
        },
      ],
      root: "approve",
    },
  ],
  forms: [
    {
      name: "Website lead capture",
      collection: "crm_leads",
      fields: ["name", "company", "email", "phone", "source", "notes"],
      settings: {
        title: "Talk to sales",
        description: "Tell us about your team and we will get back to you.",
        submit_label: "Send request",
        success_message: "Thanks — a sales representative will contact you.",
      },
    },
  ],
  samples: [
    {
      collection: "crm_accounts",
      rows: [{ name: "Acme Ltd", industry: "Manufacturing" }],
    },
    {
      collection: "crm_leads",
      rows: [
        {
          name: "Ada Buyer",
          company: "Acme Ltd",
          email: "ada@example.com",
          status: "new",
          source: "website",
        },
      ],
    },
  ],
};
