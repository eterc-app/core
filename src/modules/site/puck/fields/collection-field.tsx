"use client";

import type { CustomFieldRender } from "@puckeditor/core";
import { useEditorContext } from "./editor-context";

export const CollectionField: CustomFieldRender<string> = ({
  value,
  onChange,
  readOnly,
}) => {
  const { collections } = useEditorContext();
  return (
    <select
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value)}
      disabled={readOnly}
      className="h-9 w-full rounded-md border border-border bg-control px-2 text-sm"
      aria-label="Collection"
    >
      <option value="">None</option>
      {collections.map((collection) => (
        <option key={collection.name} value={collection.name}>
          {collection.label || collection.name}
        </option>
      ))}
    </select>
  );
};
