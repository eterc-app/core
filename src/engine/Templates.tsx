import type { ReactNode } from "react";
import { render_view } from "./views-registry";
import { PublicTemplate } from "@/templates/PublicTemplate";
import { Error404 } from "@/templates/Error404";

export interface EtTemplateData extends Record<string, unknown> {
  viewModule?: string;
  viewFile?: string;
  pageTitle?: string;
  theme?: string;
  additional_includes_top?: string | string[];
  additional_includes_btm?: string | string[];
}

function viewNode(data: EtTemplateData): ReactNode {
  const moduleName = String(data.viewModule ?? "");
  const file = String(data.viewFile ?? "");
  return render_view(`${moduleName}/${file}`, data);
}

export class Templates {
  /** Render a single view (parity with controller view()/display()). */
  async view(name: string, data: Record<string, unknown> = {}): Promise<ReactNode> {
    return render_view(name, data);
  }

  /** Public theme. */
  async public(data: EtTemplateData): Promise<ReactNode> {
    return (
      <PublicTemplate pageTitle={data.pageTitle ? String(data.pageTitle) : undefined}>
        {viewNode(data)}
      </PublicTemplate>
    );
  }

  /**
   * Admin views render bare. The authenticated shell lives in the dynamic route
   * layout so the sidebar and top bar persist across admin navigation.
   */
  async admin(data: EtTemplateData): Promise<ReactNode> {
    return viewNode(data);
  }

  /** 404 page. */
  async error_404(): Promise<ReactNode> {
    return <Error404 />;
  }
}
