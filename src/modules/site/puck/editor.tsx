"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { useMemo } from "react";
import type { Data } from "@puckeditor/core";
import "@puckeditor/core/puck.css";
import "./editor.css";
import type { SiteDocument } from "./data";
import { legacy_blocks_to_puck } from "./data";
import { puckConfig } from "./config";
import { EditorContext, type EditorCollection } from "./fields/editor-context";

const PuckEditorComponent = dynamic(
  () =>
    import("@puckeditor/core").then(
      (module) => module.Puck as unknown as ComponentType<Record<string, unknown>>
    ),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-full place-items-center text-sm text-muted-foreground">
        Loading editor…
      </div>
    ),
  }
) as ComponentType<Record<string, unknown>>;

export interface PuckEditorProps {
  document: SiteDocument;
  collections: EditorCollection[];
  pages: Array<{ id: string; title: string; path: string }>;
  onChange: (document: SiteDocument) => void;
  onPublish: () => void;
}

export function PuckEditor({
  document,
  collections,
  pages,
  onChange,
  onPublish,
}: PuckEditorProps) {
  const data = useMemo<Data>(() => {
    return document.engine === "puck"
      ? document.data
      : legacy_blocks_to_puck(document.blocks).data;
  }, [document]);

  const context = useMemo(
    () => ({
      collections,
      pages,
    }),
    [collections, pages]
  );

  return (
    <EditorContext.Provider value={context}>
      <div className="eterc-puck h-full min-h-0">
        <PuckEditorComponent
          config={puckConfig}
          data={data}
          onChange={(next: Data) =>
            onChange({ version: 2, engine: "puck", data: next })
          }
          onPublish={() => onPublish()}
          overrides={{
            // The site toolbar owns Save/Publish; hide Puck's duplicate button.
            headerActions: () => <></>,
          }}
          viewports={[
            { width: "100%", height: "auto", label: "Desktop", icon: "Monitor" },
            { width: 768, height: "auto", label: "Tablet", icon: "Tablet" },
            { width: 390, height: "auto", label: "Mobile", icon: "Smartphone" },
          ]}
        />
      </div>
    </EditorContext.Provider>
  );
}
