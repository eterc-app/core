"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { WidgetEventAction } from "../widget-manifest";
import { useWidgetAction } from "./widget-action-runtime";
import { useWidgetState } from "./widget-state";

interface ActionContext {
  appSlug: string;
  pageSlug: string;
  basePath: string;
  apiBase: string;
  csrfToken: string;
}

export function InputWidget({
  id,
  name,
  label,
  value,
  action,
  submitAction,
  errorAction,
  context,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  action: WidgetEventAction | null;
  submitAction: WidgetEventAction | null;
  errorAction: WidgetEventAction | null;
  context: ActionContext;
}) {
  const [current, setCurrent] = useState(value);
  const { run } = useWidgetAction({ ...context, onError: errorAction });
  const { setValue } = useWidgetState();
  const inputId = `widget-input-${id}`;
  return (
    <div className="grid gap-3">
      <Label htmlFor={inputId}>{label}</Label>
      <Input
        id={inputId}
        value={current}
        onChange={(event) => {
          setCurrent(event.target.value);
          if (name) setValue(name, event.target.value);
        }}
        onBlur={() => {
          if (action) void run(action);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && submitAction) {
            event.preventDefault();
            void run(submitAction);
          }
        }}
      />
    </div>
  );
}

function parse_options(value: unknown): Array<{ label: string; value: string }> {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry): entry is Record<string, unknown> =>
        Boolean(entry) && typeof entry === "object" && !Array.isArray(entry)
    )
    .map((entry) => ({
      label: String(entry.label ?? entry.value ?? ""),
      value: String(entry.value ?? entry.label ?? ""),
    }))
    .filter((entry) => entry.value !== "");
}

export function SelectWidget({
  id,
  name,
  label,
  value,
  options,
  action,
  errorAction,
  context,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  options: unknown;
  action: WidgetEventAction | null;
  errorAction: WidgetEventAction | null;
  context: ActionContext;
}) {
  const [current, setCurrent] = useState(value);
  const { run } = useWidgetAction({ ...context, onError: errorAction });
  const { setValue } = useWidgetState();
  const items = parse_options(options);
  return (
    <div className="grid gap-3">
      <Label htmlFor={`widget-select-${id}`}>{label}</Label>
      <Select
        value={current || undefined}
        onValueChange={(next) => {
          setCurrent(next);
          if (name) setValue(name, next);
          if (action) void run(action);
        }}
      >
        <SelectTrigger className="w-full" id={`widget-select-${id}`}>
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
