import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { create_test_database } from "../helpers/test-db";

const db = create_test_database("school-capabilities");

let store: typeof import("@/modules/cms/cms-store");
let managed: typeof import("@/modules/cms/cms-managed");
let installer: typeof import("@/modules/templates/installer");
let schoolTemplate: typeof import("@/modules/templates/manifests/school").schoolTemplate;
let capabilities: typeof import("@/modules/app_runtime/capabilities");

let principal: import("@/modules/cms/cms-types").CmsPrincipal;
let student: Record<string, unknown>;
let classRow: Record<string, unknown>;
let assessment: Record<string, unknown>;

const as_capability = <T,>(
  capability: string,
  fn: () => Promise<T>
): Promise<T> =>
  Promise.resolve(
    managed.run_with_write_trust({ kind: "capability", capability }, fn)
  );

beforeAll(async () => {
  store = await import("@/modules/cms/cms-store");
  managed = await import("@/modules/cms/cms-managed");
  installer = await import("@/modules/templates/installer");
  schoolTemplate = (await import("@/modules/templates/manifests/school"))
    .schoolTemplate;
  capabilities = await import("@/modules/app_runtime/capabilities");

  await (await import("@/modules/cms/cms-schema")).ensure_cms_schema();
  await installer.install_template({
    manifest: schoolTemplate,
    userId: 1,
    sampleData: true,
  });

  principal = {
    kind: "user",
    user_id: 1,
    user_email: "admin@example.com",
    user_username: "admin",
    api_key_id: null,
    label: "Admin",
    role: {
      id: 1,
      user_level_id: 1,
      name: "Admin",
      slug: "admin",
      description: "",
      app_access: true,
      api_access: true,
      admin_access: true,
      is_system: true,
      parent_role_id: null,
      created_at: 0,
      updated_at: 0,
    },
  };

  student =
    (await store.list_records("school_students", { limit: 1 })).rows[0] ??
    (await store.create_record("school_students", {
      first_name: "Test",
      last_name: "Student",
      class_id: String(
        (await store.list_records("school_classes", { limit: 1 })).rows[0]?.id
      ),
    }));
  classRow = (await store.list_records("school_classes", { limit: 1 })).rows[0]!;
  const assessments = await store.list_records("school_assessments", {
    limit: 1,
  });
  assessment =
    assessments.rows[0] ??
    (await store.create_record("school_assessments", {
      name: "Unit test",
      class_id: String(classRow.id),
      subject: "Maths",
      max_score: 100,
    }));
}, 120_000);

afterAll(() => {
  db.cleanup();
});

describe("school capabilities", () => {
  test("enrollment, attendance and grades are managed", async () => {
    for (const name of [
      "school_enrollments",
      "school_attendance",
      "school_grades",
      "school_fee_invoices",
      "school_payments",
    ]) {
      const collection = await store.get_collection(name);
      expect(collection.settings.managed).toBe(true);
    }
  });

  test("a student can be enrolled and attendance recorded", async () => {
    await capabilities.run_capability({
      id: "school.enrollment.create",
      input: {
        student_id: student.id,
        class_id: classRow.id,
        term: "2026",
      },
      principal,
      app: { id: "school", slug: "school" },
      page: { id: "attendance", slug: "attendance" },
    });

    const result = await capabilities.run_capability({
      id: "school.attendance.record",
      input: {
        class_id: classRow.id,
        attendance_date: "2026-03-02",
        records: [{ student_id: student.id, status: "present" }],
      },
      principal,
      app: { id: "school", slug: "school" },
      page: { id: "attendance", slug: "attendance" },
    });
    expect((result.data as { saved: number }).saved).toBe(1);

    const rows = await store.list_records("school_attendance", {
      filter: {
        _and: [
          { class_id: { _eq: String(classRow.id) } },
          { student_id: { _eq: String(student.id) } },
        ],
      },
      limit: 10,
      page: 1,
    });
    expect(rows.total).toBe(1);
    expect(rows.rows[0]?.status).toBe("present");
  });

  test("grades compute a letter and reject scores above the maximum", async () => {
    const result = await capabilities.run_capability({
      id: "school.grades.record",
      input: {
        assessment_id: assessment.id,
        records: [{ student_id: student.id, score: 85 }],
      },
      principal,
      app: { id: "school", slug: "school" },
      page: { id: "grades", slug: "grades" },
    });
    expect((result.data as { saved: number }).saved).toBe(1);
    const rows = await store.list_records("school_grades", {
      filter: { student_id: { _eq: String(student.id) } },
      limit: 10,
      page: 1,
    });
    expect(rows.rows[0]?.grade).toBe("B");

    await expect(
      capabilities.run_capability({
        id: "school.grades.record",
        input: {
          assessment_id: assessment.id,
          records: [{ student_id: student.id, score: 120 }],
        },
        principal,
        app: { id: "school", slug: "school" },
        page: { id: "grades", slug: "grades" },
      })
    ).rejects.toThrow(/above the assessment maximum/i);
  });

  test("an invoice can be generated and paid", async () => {
    const invoice = await capabilities.run_capability({
      id: "school.invoice.generate",
      input: { student_id: student.id, term: "2026", amount: 500 },
      principal,
      app: { id: "school", slug: "school" },
      page: { id: "fees", slug: "fees" },
    });
    const invoiceRow = invoice.data as Record<string, unknown>;
    const payment = await capabilities.run_capability({
      id: "school.payment.record",
      input: {
        invoice_id: invoiceRow.id,
        amount: 200,
        method: "cash",
      },
      principal,
      app: { id: "school", slug: "school" },
      page: { id: "fees", slug: "fees" },
    });
    expect(payment.data).toBeTruthy();
    const updated = await store.get_record(
      "school_fee_invoices",
      invoiceRow.id as number
    );
    expect(Number(updated.paid)).toBe(200);
    expect(Number(updated.balance)).toBe(300);
  });

  test("generic writes to attendance are rejected", async () => {
    await expect(
      store.create_record("school_attendance", {
        student_id: String(student.id),
        class_id: String(classRow.id),
        attendance_date: "2026-03-03",
        status: "present",
      })
    ).rejects.toThrow(/managed/i);
    expect(
      await as_capability("school.attendance.record", async () => true)
    ).toBe(true);
  });
});
