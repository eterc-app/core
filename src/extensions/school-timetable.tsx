"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ExtensionContext } from "@/modules/app_runtime/extensions";

interface Row {
  id: string | number;
  name?: string;
  class_id?: string | number;
  subject?: string;
  day?: string;
  start_time?: string;
  end_time?: string;
  room?: string;
  teacher_name?: string;
  [key: string]: unknown;
}

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];

async function api<T>(path: string): Promise<T> {
  const response = await fetch(path, { headers: { Accept: "application/json" } });
  const body = (await response.json().catch(() => null)) as
    | { data?: T; error?: string }
    | null;
  if (!response.ok) throw new Error(body?.error || `Request failed (${response.status}).`);
  return body?.data as T;
}

export default function SchoolTimetableView(ctx: ExtensionContext) {
  const linkedClassId = String(
    (ctx.principal.link?.values?.class_id as string | number | undefined) ?? ""
  );
  const [classes, setClasses] = useState<Row[]>([]);
  const [classId, setClassId] = useState(linkedClassId);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void api<Row[]>("/api/v1/cms/items/school_classes?limit=100&sort=name")
      .then((loaded) => {
        setClasses(loaded);
        if (!classId && loaded[0]) setClassId(String(loaded[0].id));
      })
      .catch(() => setClasses([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async () => {
    if (!classId) return;
    setLoading(true);
    try {
      const filter = encodeURIComponent(
        JSON.stringify({ class_id: { _eq: classId } })
      );
      const loaded = await api<Row[]>(
        `/api/v1/cms/items/school_timetable?limit=200&filter=${filter}`
      );
      setRows(loaded);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load the timetable.");
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => {
    void load();
  }, [load]);

  const grouped = useMemo(() => {
    const map: Record<string, Row[]> = {};
    for (const day of DAYS) {
      map[day] = rows
        .filter((row) => String(row.day ?? "").toLowerCase() === day)
        .sort((left, right) =>
          String(left.start_time ?? "").localeCompare(String(right.start_time ?? ""))
        );
    }
    return map;
  }, [rows]);

  return (
    <section className="space-y-4 bg-background p-5">
      <div className="flex flex-wrap items-center gap-3">
        <CalendarClock className="size-5 text-muted-foreground" />
        <div className="min-w-48 grid gap-3">
          <Label htmlFor="timetable-class">Class</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger id="timetable-class">
              <SelectValue placeholder="Choose a class" />
            </SelectTrigger>
            <SelectContent>
              {classes.map((entry) => (
                <SelectItem key={String(entry.id)} value={String(entry.id)}>
                  {String(entry.name ?? entry.id)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {loading ? (
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading…
          </span>
        ) : null}
      </div>

      <div className="grid gap-3 lg:grid-cols-5">
        {DAYS.map((day) => (
          <div key={day} className="space-y-2 rounded-lg border border-border p-3">
            <h3 className="text-sm font-semibold capitalize">{day}</h3>
            {grouped[day]?.length === 0 ? (
              <p className="text-xs text-muted-foreground">No periods.</p>
            ) : (
              grouped[day]?.map((row) => (
                <div key={String(row.id)} className="space-y-1 rounded-md bg-muted/50 p-2">
                  <Badge variant="outline" className="rounded-md text-xs">
                    {String(row.start_time ?? "")}–{String(row.end_time ?? "")}
                  </Badge>
                  <p className="text-sm font-medium">{String(row.subject ?? "")}</p>
                  <p className="text-xs text-muted-foreground">
                    {[row.room, row.teacher_name].filter(Boolean).join(" · ")}
                  </p>
                </div>
              ))
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
