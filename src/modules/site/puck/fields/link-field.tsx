"use client";

import type { CustomFieldRender } from "@puckeditor/core";
import { useEditorContext } from "./editor-context";

function is_safe(value: string): boolean {
  return !value || /^(https?:\/\/|mailto:|\/|#)/i.test(value);
}

export const LinkField: CustomFieldRender<string> = ({
  value,
  onChange,
  readOnly,
}) => {
  const { pages } = useEditorContext();
  const current = value ?? "";
  return (
    <div className="grid gap-1">
      <div className="flex gap-2">
        <input
          type="text"
          value={current}
          readOnly={readOnly}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 min-w-0 flex-1 rounded-md border border-border bg-control px-2 text-sm"
          aria-label="Link"
        />
        <select
          value=""
          onChange={(event) => {
            if (event.target.value) onChange(event.target.value);
          }}
          className="h-9 w-28 rounded-md border border-border bg-control px-2 text-sm"
          aria-label="Link to page"
        >
          <option value="">Page</option>
          {pages.map((page) => (
            <option key={page.id} value={`/site${page.path === "/" ? "" : page.path}`}>
              {page.title}
            </option>
          ))}
        </select>
      </div>
      {!is_safe(current) ? (
        <p className="text-xs text-destructive">Use http, https, mailto, / or #.</p>
      ) : null}
    </div>
  );
};
