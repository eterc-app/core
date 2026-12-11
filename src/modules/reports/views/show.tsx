import type { EtViewProps } from "@/engine/views-registry";
import { PrintButton } from "./print-button";

export default function PrintShow({ title, html, css }: EtViewProps) {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <style dangerouslySetInnerHTML={{ __html: String(css ?? "") }} />
      <div className="no-print fixed right-4 top-4 z-10 flex gap-2">
        <PrintButton />
        <a
          href="/admin/content"
          className="inline-flex h-9 items-center rounded-lg border border-border bg-control px-3 text-sm"
        >
          Back
        </a>
      </div>
      <div
        className="print-root"
        dangerouslySetInnerHTML={{ __html: String(html ?? "") }}
      />
      <span className="sr-only">{String(title ?? "")}</span>
    </main>
  );
}
