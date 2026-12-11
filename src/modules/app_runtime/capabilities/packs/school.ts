import { z } from "zod";
import { EtHttpError } from "@/engine/signals";
import { authorize } from "@/modules/cms/cms-access";
import {
  create_record,
  get_record,
  list_records,
  update_record,
} from "@/modules/cms/cms-store";
import { registerCapability } from "../registry";

const identifier = z.union([z.string().min(1), z.number()]);
const money = z.coerce.number();

const attendance_input = z.object({
  class_id: identifier,
  attendance_date: z.string().min(1),
  records: z
    .array(
      z.object({
        student_id: identifier,
        status: z.enum(["present", "absent", "late", "excused"]),
        notes: z.string().optional(),
      })
    )
    .min(1),
});

const attendance_output = z.object({
  saved: z.number(),
  created: z.number(),
  updated: z.number(),
});

registerCapability({
  id: "school.attendance.record",
  title: "Record class attendance",
  description: "Upsert attendance for a class and date after checking enrollment.",
  pack: "school",
  inputFields: [
    { key: "class_id", label: "Class", type: "relation", required: true },
    { key: "attendance_date", label: "Date", type: "date", required: true },
    { key: "records", label: "Records", type: "json", required: true },
  ],
  input: attendance_input,
  output: attendance_output,
  collections: ["school_attendance", "school_enrollments"],
  writes: true,
  transaction: true,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "school_enrollments", "read");
    await authorize(ctx.principal, "school_attendance", "create");
    await authorize(ctx.principal, "school_attendance", "update");
    const date = new Date(input.attendance_date);
    const attendanceDate = Number.isNaN(date.getTime())
      ? input.attendance_date
      : date.toISOString();
    const studentIds = input.records.map((entry) => String(entry.student_id));
    const enrolled = await list_records("school_enrollments", {
      filter: {
        _and: [
          { class_id: { _eq: String(input.class_id) } },
          { status: { _eq: "enrolled" } },
          { student_id: { _in: studentIds } },
        ],
      },
      limit: 1000,
      page: 1,
    });
    const enrolledIds = new Set(
      enrolled.rows.map((row) => String(row.student_id))
    );
    const missing = studentIds.filter((id) => !enrolledIds.has(id));
    if (missing.length > 0) {
      throw new EtHttpError(
        409,
        `Student ${missing[0]} is not enrolled in this class.`
      );
    }
    const existing = await list_records("school_attendance", {
      filter: {
        _and: [
          { class_id: { _eq: String(input.class_id) } },
          { attendance_date: { _eq: attendanceDate } },
          { student_id: { _in: studentIds } },
        ],
      },
      limit: 1000,
      page: 1,
    });
    const byStudent = new Map(
      existing.rows.map((row) => [String(row.student_id), row])
    );
    let created = 0;
    let updated = 0;
    for (const entry of input.records) {
      const values = {
        student_id: String(entry.student_id),
        class_id: String(input.class_id),
        attendance_date: attendanceDate,
        status: entry.status,
        notes: entry.notes ?? "",
      };
      const current = byStudent.get(String(entry.student_id));
      if (current) {
        await update_record(
          "school_attendance",
          current.id as string | number,
          values,
          ctx.principal.user_id,
          { client: ctx.client }
        );
        updated += 1;
      } else {
        await create_record("school_attendance", values, ctx.principal.user_id, {
          client: ctx.client,
        });
        created += 1;
      }
    }
    return { saved: created + updated, created, updated };
  },
});

const grades_input = z.object({
  assessment_id: identifier,
  records: z
    .array(
      z.object({
        student_id: identifier,
        score: money.min(0),
        remarks: z.string().optional(),
      })
    )
    .min(1),
});

const grades_output = z.object({
  saved: z.number(),
  created: z.number(),
  updated: z.number(),
});

function letter_grade(score: number, maxScore: number): string {
  const percent = maxScore > 0 ? (score / maxScore) * 100 : 0;
  if (percent >= 90) return "A";
  if (percent >= 80) return "B";
  if (percent >= 70) return "C";
  if (percent >= 60) return "D";
  return "F";
}

registerCapability({
  id: "school.grades.record",
  title: "Record assessment grades",
  description: "Upsert grades for an assessment and compute letter grades.",
  pack: "school",
  inputFields: [
    { key: "assessment_id", label: "Assessment", type: "relation", required: true },
    { key: "records", label: "Records", type: "json", required: true },
  ],
  input: grades_input,
  output: grades_output,
  collections: ["school_assessments", "school_grades"],
  writes: true,
  transaction: true,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "school_assessments", "read");
    await authorize(ctx.principal, "school_grades", "create");
    await authorize(ctx.principal, "school_grades", "update");
    const assessment = await get_record(
      "school_assessments",
      input.assessment_id
    );
    const maxScore = Number(assessment.max_score ?? 100);
    const studentIds = input.records.map((entry) => String(entry.student_id));
    const existing = await list_records("school_grades", {
      filter: {
        _and: [
          { assessment_id: { _eq: String(input.assessment_id) } },
          { student_id: { _in: studentIds } },
        ],
      },
      limit: 1000,
      page: 1,
    });
    const byStudent = new Map(
      existing.rows.map((row) => [String(row.student_id), row])
    );
    let created = 0;
    let updated = 0;
    for (const entry of input.records) {
      const score = Number(entry.score);
      if (score > maxScore + 0.005) {
        throw new EtHttpError(
          400,
          `Score ${score} is above the assessment maximum of ${maxScore}.`
        );
      }
      const values = {
        assessment_id: String(input.assessment_id),
        student_id: String(entry.student_id),
        score,
        grade: letter_grade(score, maxScore),
        remarks: entry.remarks ?? "",
      };
      const current = byStudent.get(String(entry.student_id));
      if (current) {
        await update_record(
          "school_grades",
          current.id as string | number,
          values,
          ctx.principal.user_id,
          { client: ctx.client }
        );
        updated += 1;
      } else {
        await create_record("school_grades", values, ctx.principal.user_id, {
          client: ctx.client,
        });
        created += 1;
      }
    }
    return { saved: created + updated, created, updated };
  },
});

const enrollment_input = z.object({
  student_id: identifier,
  class_id: identifier,
  term: z.string().optional(),
});

registerCapability({
  id: "school.enrollment.create",
  title: "Enroll a student",
  description: "Create an active enrollment for a student and class.",
  pack: "school",
  input: enrollment_input,
  output: z.record(z.string(), z.unknown()),
  collections: ["school_enrollments"],
  writes: true,
  transaction: false,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "school_enrollments", "create");
    return await create_record(
      "school_enrollments",
      {
        student_id: String(input.student_id),
        class_id: String(input.class_id),
        term: input.term ?? "",
        status: "enrolled",
      },
      ctx.principal.user_id,
      { client: ctx.client }
    );
  },
});

const invoice_input = z.object({
  student_id: identifier,
  term: z.string().optional(),
  amount: money.min(0),
});

registerCapability({
  id: "school.invoice.generate",
  title: "Generate a fee invoice",
  description: "Create a fee invoice for a student and term.",
  pack: "school",
  input: invoice_input,
  output: z.record(z.string(), z.unknown()),
  collections: ["school_fee_invoices"],
  writes: true,
  transaction: false,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "school_fee_invoices", "create");
    return await create_record(
      "school_fee_invoices",
      {
        student_id: String(input.student_id),
        term: input.term ?? "",
        amount: input.amount,
        paid: 0,
      },
      ctx.principal.user_id,
      { client: ctx.client }
    );
  },
});

const payment_input = z.object({
  invoice_id: identifier,
  amount: money.positive(),
  method: z.enum(["cash", "card", "transfer"]).optional(),
  reference: z.string().optional(),
});

registerCapability({
  id: "school.payment.record",
  title: "Record an invoice payment",
  description: "Allocate a payment to an invoice and update its paid balance.",
  pack: "school",
  input: payment_input,
  output: z.record(z.string(), z.unknown()),
  collections: ["school_payments", "school_fee_invoices"],
  writes: true,
  transaction: true,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "school_payments", "create");
    await authorize(ctx.principal, "school_fee_invoices", "update");
    const invoice = await get_record("school_fee_invoices", input.invoice_id);
    const amount = Number(invoice.amount ?? 0);
    const paid = Number(invoice.paid ?? 0);
    const balance = Math.max(0, amount - paid);
    if (input.amount > balance + 0.005) {
      throw new EtHttpError(
        400,
        `Payment exceeds the ${balance.toFixed(2)} invoice balance.`
      );
    }
    const payment = await create_record(
      "school_payments",
      {
        invoice_id: String(input.invoice_id),
        amount: input.amount,
        method: input.method ?? "cash",
        paid_at: new Date().toISOString(),
        reference: input.reference ?? "",
      },
      ctx.principal.user_id,
      { client: ctx.client }
    );
    await update_record(
      "school_fee_invoices",
      input.invoice_id,
      { paid: paid + input.amount },
      ctx.principal.user_id,
      { client: ctx.client }
    );
    return payment;
  },
});
