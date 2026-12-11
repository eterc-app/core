import { Badge } from "@/components/ui/badge";
import type { ExtensionContext } from "@/modules/app_runtime/extensions";

export default function WelcomePage(ctx: ExtensionContext) {
  const name = String(ctx.principal.label || "there");
  const rows = Array.isArray(ctx.data.rows) ? ctx.data.rows : [];
  return (
    <div className="space-y-4 bg-background p-6">
      <Badge variant="outline" className="rounded-md">
        Custom page extension
      </Badge>
      <h2 className="text-2xl font-semibold">Welcome, {name}</h2>
      <p className="text-sm text-muted-foreground">
        This page is registered in project code through the extension registry.
        It can use the same app, principal, query and binding context as built-in
        pages.
      </p>
      <p className="text-sm">
        Current page: <code>{ctx.page.slug}</code> · {rows.length} rows in page
        data.
      </p>
    </div>
  );
}
