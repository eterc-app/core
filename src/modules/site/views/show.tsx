import type { EtViewProps } from "@/engine/views-registry";
import type { SiteBlock } from "../blocks";
import type { SitePage, SiteSettings } from "../site-store";
import { SitePageView } from "../render";
import { PuckSiteView } from "../puck/render";

export default function SiteShow({
  page,
  settings,
  blocks,
  theme_css,
  preview,
  dynamic_mode,
  dynamic_record,
  dynamic_records,
  display_field,
  locale,
}: EtViewProps) {
  const currentPage = page as SitePage;
  const currentSettings = settings as SiteSettings;

  if (currentPage?.document?.engine === "puck") {
    return (
      <PuckSiteView
        document={currentPage.document}
        settings={currentSettings}
        preview={Boolean(preview)}
        dynamicMode={String(dynamic_mode ?? "")}
        dynamicRecord={
          dynamic_record && typeof dynamic_record === "object"
            ? (dynamic_record as Record<string, unknown>)
            : null
        }
        dynamicRecords={
          Array.isArray(dynamic_records)
            ? (dynamic_records as Array<Record<string, unknown>>)
            : []
        }
        displayField={String(display_field ?? "")}
        locale={String(locale ?? "")}
        path={currentPage.path}
      />
    );
  }

  return (
    <SitePageView
      page={currentPage}
      settings={currentSettings}
      blocks={Array.isArray(blocks) ? (blocks as SiteBlock[]) : undefined}
      themeCss={typeof theme_css === "string" ? theme_css : undefined}
      preview={Boolean(preview)}
      dynamicMode={String(dynamic_mode ?? "")}
      dynamicRecord={
        dynamic_record && typeof dynamic_record === "object"
          ? (dynamic_record as Record<string, unknown>)
          : null
      }
      dynamicRecords={
        Array.isArray(dynamic_records)
          ? (dynamic_records as Array<Record<string, unknown>>)
          : []
      }
      displayField={String(display_field ?? "")}
      locale={String(locale ?? "")}
    />
  );
}
