"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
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
  assessment_id?: string | number;
  student_id?: string | number;
  score?: number | string;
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

export default function SchoolGradebook(_ctx: ExtensionContext) {
  const [classes, setClasses] = useState<Row[]>([]);
  const [classId, setClassId] = useState("");
  const [assessments, setAssessments] = useState<Row[]>([]);
  const [assessmentId, setAssessmentId] = useState("");
  const [students, setStudents] = useState<Row[]>([]);
  const [grades, setGrades] = useState<Record<string, Row>>({});
  const [scores, setScores] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void api<Row[]>("/api/v1/cms/items/school_classes?limit=100&sort=name")
      .then((rows) => {
        setClasses(rows);
        if (rows[0]) setClassId(String(rows[0].id));
      })
      .catch(() => setClasses([]));
  }, []);

  useEffect(() => {
    if (!classId) {
      setAssessments([]);
      setAssessmentId("");
      return;
    }
    const filter = encodeURIComponent(
      JSON.stringify({ class_id: { _eq: classId } })
    );
    void api<Row[]>(
      `/api/v1/cms/items/school_assessments?limit=100&filter=${filter}`
    )
      .then((rows) => {
        setAssessments(rows);
        setAssessmentId(rows[0] ? String(rows[0].id) : "");
      })
      .catch(() => setAssessments([]));
  }, [classId]);

  const load = useCallback(async () => {
    if (!classId || !assessmentId) return;
    setLoading(true);
    try {
      const classFilter = encodeURIComponent(
        JSON.stringify({ class_id: { _eq: classId } })
      );
      const assessmentFilter = encodeURIComponent(
        JSON.stringify({ assessment_id: { _eq: assessmentId } })
      );
      const [studentRows, gradeRows] = await Promise.all([
        api<Row[]>(`/api/v1/cms/items/school_students?limit=200&filter=${classFilter}`),
        api<Row[]>(`/api/v1/cms/items/school_grades?limit=500&filter=${assessmentFilter}`),
      ]);
      setStudents(studentRows);
      const existing: Record<string, Row> = {};
      const scoreMap: Record<string, string> = {};
      for (const row of gradeRows) {
        const key = String(row.student_id ?? "");
        existing[key] = row;
        scoreMap[key] = row.score === null || row.score === undefined ? "" : String(row.score);
      }
      setGrades(existing);
      setScores(scoreMap);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load the gradebook.");
    } finally {
      setLoading(false);
    }
  }, [assessmentId, classId]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(async () => {
    if (!assessmentId) return;
    setSaving(true);
    try {
      for (const student of students) {
        const key = String(student.id);
        const value = scores[key] ?? "";
        if (value === "") continue;
        const existing = grades[key];
        const values = {
          assessment_id: assessmentId,
          student_id: String(student.id),
          score: Number(value),
        };
        if (existing?.id !== undefined) {
          await write(
            "PATCH",
            `/api/v1/cms/items/school_grades/${encodeURIComponent(String(existing.id))}`,
            values
          );
        } else {
          await write("POST", "/api/v1/cms/items/school_grades", values);
        }
      }
      toast.success("Grades saved.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save grades.");
    } finally {
      setSaving(false);
    }
  }, [assessmentId, grades, load, scores, students]);

  return (
    <section className="space-y-4 bg-background p-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 grid gap-3">
          <Label htmlFor="gradebook-class">Class</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger id="gradebook-class"><SelectValue placeholder="Class" /></SelectTrigger>
            <SelectContent>
              {classes.map((entry) => (
                <SelectItem key={String(entry.id)} value={String(entry.id)}>
                  {String(entry.name ?? entry.id)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-56 grid gap-3">
          <Label htmlFor="gradebook-assessment">Assessment</Label>
          <Select value={assessmentId} onValueChange={setAssessmentId}>
            <SelectTrigger id="gradebook-assessment"><SelectValue placeholder="Assessment" /></SelectTrigger>
            <SelectContent>
              {assessments.map((entry) => (
                <SelectItem key={String(entry.id)} value={String(entry.id)}>
                  {String(entry.name ?? entry.id)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={() => void save()} disabled={saving || students.length === 0}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Save
        </Button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-surface-subtle text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Student</th>
              <th className="px-3 py-2 font-medium">Score</th>
              <th className="px-3 py-2 font-medium">Letter</th>
            </tr>
          </thead>
          <tbody>
            {students.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-3 py-8 text-center text-muted-foreground">
                  {loading ? "Loading…" : "No students or assessments for this class."}
                </td>
              </tr>
            ) : (
              students.map((student) => {
                const key = String(student.id);
                const score = scores[key] ?? "";
                const numeric = Number(score);
                const letter = !score
                  ? "—"
                  : numeric >= 90
                    ? "A"
                    : numeric >= 80
                      ? "B"
                      : numeric >= 70
                        ? "C"
                        : numeric >= 60
                          ? "D"
                          : "F";
                return (
                  <tr key={key} className="border-b border-border last:border-b-0">
                    <td className="px-3 py-2 font-medium">{student_name(student)}</td>
                    <td className="px-3 py-2">
                      <Input
                        value={score}
                        onChange={(event) =>
                          setScores((values) => ({ ...values, [key]: event.target.value }))
                        }
                        inputMode="decimal"
                        className="h-8 w-24"
                      />
                    </td>
                    <td className="px-3 py-2">{letter}</td>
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
