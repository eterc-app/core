"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  first_name?: string;
  last_name?: string;
  class_id?: string | number;
  student_id?: string | number;
  attendance_date?: string;
  status?: string;
  [key: string]: unknown;
}

async function api<T>(path: string): Promise<T> {
  const response = await fetch(path, { headers: { Accept: "application/json" } });
  const body = (await response.json().catch(() => null)) as
    | { data?: T; error?: string }
    | null;
  if (!response.ok) throw new Error(body?.error || `Request failed (${response.status}).`);
  return body?.data as T;
}

async function write(
  method: "POST" | "PATCH",
  path: string,
  values: Record<string, unknown>
): Promise<Row> {
  const response = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(values),
  });
  const body = (await response.json().catch(() => null)) as
    | { data?: Row; error?: string }
    | null;
  if (!response.ok) throw new Error(body?.error || `Request failed (${response.status}).`);
  return body?.data as Row;
}

function student_name(row: Row): string {
  return (
    [row.first_name, row.last_name].filter(Boolean).join(" ") ||
    String(row.name ?? row.id)
  );
}

export default function SchoolAttendanceGrid(_ctx: ExtensionContext) {
  const [classes, setClasses] = useState<Row[]>([]);
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [students, setStudents] = useState<Row[]>([]);
  const [attendance, setAttendance] = useState<Record<string, Row>>({});
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadClasses = useCallback(async () => {
    try {
      const rows = await api<Row[]>(
        "/api/v1/cms/items/school_classes?limit=100&sort=name&direction=asc"
      );
      setClasses(Array.isArray(rows) ? rows : []);
      if (!classId && rows[0]) setClassId(String(rows[0].id));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load classes.");
    }
  }, [classId]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  const loadRoster = useCallback(async () => {
    if (!classId) return;
    setLoading(true);
    try {
      const filter = encodeURIComponent(
        JSON.stringify({ class_id: { _eq: classId } })
      );
      const [studentRows, attendanceRows] = await Promise.all([
        api<Row[]>(`/api/v1/cms/items/school_students?limit=200&filter=${filter}`),
        api<Row[]>(
          `/api/v1/cms/items/school_attendance?limit=500&filter=${filter}`
        ),
      ]);
      setStudents(Array.isArray(studentRows) ? studentRows : []);
      const dayRows = (Array.isArray(attendanceRows) ? attendanceRows : []).filter(
        (row) => String(row.attendance_date ?? "").startsWith(date)
      );
      const existing: Record<string, Row> = {};
      const statusMap: Record<string, string> = {};
      for (const row of dayRows) {
        const key = String(row.student_id ?? "");
        existing[key] = row;
        statusMap[key] = String(row.status ?? "present");
      }
      setAttendance(existing);
      setStatuses(statusMap);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load the roster.");
    } finally {
      setLoading(false);
    }
  }, [classId, date]);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  const presentCount = useMemo(
    () => Object.values(statuses).filter((status) => status === "present").length,
    [statuses]
  );

  const save = useCallback(async () => {
    if (!classId) return;
    setSaving(true);
    try {
      for (const student of students) {
        const key = String(student.id);
        const status = statuses[key] ?? "present";
        const existing = attendance[key];
        const values = {
          student_id: String(student.id),
          class_id: classId,
          attendance_date: `${date}T00:00:00.000Z`,
          status,
        };
        if (existing?.id !== undefined) {
          await write(
            "PATCH",
            `/api/v1/cms/items/school_attendance/${encodeURIComponent(String(existing.id))}`,
            values
          );
        } else {
          await write("POST", "/api/v1/cms/items/school_attendance", values);
        }
      }
      toast.success("Attendance saved.");
      await loadRoster();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save attendance.");
    } finally {
      setSaving(false);
    }
  }, [attendance, classId, date, loadRoster, statuses, students]);

  return (
    <section className="space-y-4 bg-background p-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 grid gap-3">
          <Label htmlFor="attendance-class">Class</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger id="attendance-class">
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
        <div className="grid gap-3">
          <Label htmlFor="attendance-date">Date</Label>
          <Input
            id="attendance-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>
        <Button onClick={() => void loadRoster()} variant="outline" disabled={loading}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          Load
        </Button>
        <Button onClick={() => void save()} disabled={saving || students.length === 0}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Save
        </Button>
        <p className="ml-auto text-sm text-muted-foreground">
          {presentCount} present / {students.length} students
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-surface-subtle text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Student</th>
              <th className="px-3 py-2 font-medium">Present</th>
              <th className="px-3 py-2 font-medium">Absent</th>
              <th className="px-3 py-2 font-medium">Late</th>
              <th className="px-3 py-2 font-medium">Excused</th>
            </tr>
          </thead>
          <tbody>
            {students.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">
                  Choose a class with enrolled students.
                </td>
              </tr>
            ) : (
              students.map((student) => {
                const key = String(student.id);
                const current = statuses[key] ?? "present";
                return (
                  <tr key={key} className="border-b border-border last:border-b-0">
                    <td className="px-3 py-2 font-medium">{student_name(student)}</td>
                    {(["present", "absent", "late", "excused"] as const).map((status) => (
                      <td key={status} className="px-3 py-2">
                        <input
                          type="radio"
                          name={`attendance-${key}`}
                          checked={current === status}
                          onChange={() =>
                            setStatuses((values) => ({ ...values, [key]: status }))
                          }
                        />
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
