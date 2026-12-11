import type { TemplateManifest } from "../installer";

const parentScope = (field: string) => ({
  match: "all" as const,
  conditions: [
    {
      field,
      operator: "_in" as const,
      value: "$portal.link.student_ids",
    },
  ],
});

const studentScope = (field: string) => ({
  match: "all" as const,
  conditions: [
    {
      field,
      operator: "_eq" as const,
      value: "$portal.link.id",
    },
  ],
});

export const schoolTemplate: TemplateManifest = {
  id: "school",
  name: "School management",
  description:
    "Students, guardians, classes, attendance, assessments, grades, fees and a parent portal.",
  category: "Education",
  version: "1.0.0",
  schema_version: 2,
  requires: [
    "school.enrollment.create",
    "school.attendance.record",
    "school.grades.record",
    "school.invoice.generate",
    "school.payment.record",
  ],
  managed_collections: [
    "school_enrollments",
    "school_attendance",
    "school_grades",
    "school_fee_invoices",
    "school_payments",
  ],
  icon: "graduation-cap",
  collections: [
    {
      name: "school_classes",
      label: "Classes",
      icon: "school",
      display_template: "{{ name }}",
      fields: [
        { name: "name", type: "string", required: true },
        { name: "academic_year", type: "string" },
        { name: "room", type: "string" },
        { name: "teacher_name", type: "string" },
      ],
    },
    {
      name: "school_staff",
      label: "Staff",
      icon: "users",
      display_template: "{{ name }}",
      fields: [
        { name: "name", type: "string", required: true },
        { name: "email", type: "string", interface: "email" },
        { name: "phone", type: "string", interface: "phone" },
        { name: "job_title", type: "string" },
      ],
    },
    {
      name: "school_timetable",
      label: "Timetable",
      icon: "calendar-clock",
      fields: [
        {
          name: "class_id",
          type: "relation",
          interface: "many_to_one",
          required: true,
          options: { relatedCollection: "school_classes" },
        },
        { name: "subject", type: "string", required: true },
        {
          name: "day",
          type: "select",
          interface: "dropdown",
          options: {
            choices: [
              { text: "Monday", value: "monday" },
              { text: "Tuesday", value: "tuesday" },
              { text: "Wednesday", value: "wednesday" },
              { text: "Thursday", value: "thursday" },
              { text: "Friday", value: "friday" },
            ],
          },
        },
        { name: "start_time", type: "string" },
        { name: "end_time", type: "string" },
        { name: "room", type: "string" },
        { name: "teacher_name", type: "string" },
      ],
    },
    {
      name: "school_guardians",
      label: "Guardians",
      icon: "user-round",
      display_template: "{{ name }}",
      fields: [
        { name: "name", type: "string", required: true },
        { name: "email", type: "string", interface: "email" },
        { name: "phone", type: "string", interface: "phone" },
        {
          name: "student_ids",
          type: "json",
          label: "Student IDs",
          options: {},
        },
      ],
    },
    {
      name: "school_students",
      label: "Students",
      icon: "graduation-cap",
      display_template: "{{ first_name }} {{ last_name }}",
      fields: [
        { name: "first_name", type: "string", required: true },
        { name: "last_name", type: "string", required: true },
        {
          name: "admission_no",
          type: "string",
          interface: "auto_number",
          readonly: true,
          options: { prefix: "STU-", padding: 4 },
        },
        { name: "date_of_birth", type: "datetime", interface: "datetime" },
        {
          name: "gender",
          type: "select",
          interface: "dropdown",
          options: {
            choices: [
              { text: "Female", value: "female" },
              { text: "Male", value: "male" },
              { text: "Other", value: "other" },
            ],
          },
        },
        {
          name: "class_id",
          type: "relation",
          interface: "many_to_one",
          options: { relatedCollection: "school_classes" },
        },
        {
          name: "guardian_id",
          type: "relation",
          interface: "many_to_one",
          options: { relatedCollection: "school_guardians" },
        },
      ],
    },
    {
      name: "school_enrollments",
      label: "Enrollments",
      icon: "clipboard-list",
      settings: {
        managed: true,
        managed_by: ["school.enrollment.create"],
        allow_admin_write: true,
      },
      fields: [
        {
          name: "student_id",
          type: "relation",
          interface: "many_to_one",
          required: true,
          options: { relatedCollection: "school_students" },
        },
        {
          name: "class_id",
          type: "relation",
          interface: "many_to_one",
          required: true,
          options: { relatedCollection: "school_classes" },
        },
        { name: "term", type: "string" },
        {
          name: "status",
          type: "select",
          interface: "dropdown",
          options: {
            choices: [
              { text: "Enrolled", value: "enrolled" },
              { text: "Withdrawn", value: "withdrawn" },
              { text: "Graduated", value: "graduated" },
            ],
          },
        },
      ],
    },
    {
      name: "school_attendance",
      label: "Attendance",
      icon: "calendar-check",
      settings: {
        managed: true,
        managed_by: ["school.attendance.record"],
        allow_admin_write: true,
      },
      fields: [
        {
          name: "student_id",
          type: "relation",
          interface: "many_to_one",
          required: true,
          options: { relatedCollection: "school_students" },
        },
        {
          name: "class_id",
          type: "relation",
          interface: "many_to_one",
          options: { relatedCollection: "school_classes" },
        },
        { name: "attendance_date", type: "datetime", interface: "datetime", required: true },
        {
          name: "status",
          type: "select",
          interface: "dropdown",
          required: true,
          options: {
            choices: [
              { text: "Present", value: "present" },
              { text: "Absent", value: "absent" },
              { text: "Late", value: "late" },
              { text: "Excused", value: "excused" },
            ],
          },
        },
        { name: "notes", type: "text", interface: "textarea" },
      ],
    },
    {
      name: "school_assessments",
      label: "Assessments",
      icon: "clipboard-check",
      display_template: "{{ name }}",
      fields: [
        { name: "name", type: "string", required: true },
        {
          name: "class_id",
          type: "relation",
          interface: "many_to_one",
          options: { relatedCollection: "school_classes" },
        },
        { name: "subject", type: "string" },
        { name: "assessment_date", type: "datetime", interface: "datetime" },
        { name: "max_score", type: "decimal", interface: "number" },
      ],
    },
    {
      name: "school_grades",
      label: "Grades",
      icon: "award",
      settings: {
        managed: true,
        managed_by: ["school.grades.record"],
        allow_admin_write: true,
      },
      fields: [
        {
          name: "assessment_id",
          type: "relation",
          interface: "many_to_one",
          required: true,
          options: { relatedCollection: "school_assessments" },
        },
        {
          name: "student_id",
          type: "relation",
          interface: "many_to_one",
          required: true,
          options: { relatedCollection: "school_students" },
        },
        { name: "score", type: "decimal", interface: "number" },
        {
          name: "grade",
          type: "string",
          interface: "input",
          options: {},
        },
        { name: "remarks", type: "text", interface: "textarea" },
      ],
    },
    {
      name: "school_fee_invoices",
      label: "Fee invoices",
      icon: "receipt",
      display_template: "{{ invoice_no }} · {{ term }}",
      settings: {
        managed: true,
        managed_by: ["school.invoice.generate", "school.payment.record"],
        allow_admin_write: true,
      },
      fields: [
        {
          name: "student_id",
          type: "relation",
          interface: "many_to_one",
          required: true,
          options: { relatedCollection: "school_students" },
        },
        {
          name: "invoice_no",
          type: "string",
          interface: "auto_number",
          readonly: true,
          options: { prefix: "INV-{YYYY}-", padding: 4, reset: "year" },
        },
        { name: "term", type: "string" },
        { name: "amount", type: "decimal", interface: "currency", required: true },
        { name: "paid", type: "decimal", interface: "currency" },
        {
          name: "balance",
          type: "alias",
          interface: "formula",
          options: { expression: "amount - paid", outputType: "decimal" },
        },
        {
          name: "fee_status",
          type: "alias",
          interface: "formula",
          options: {
            expression: 'IF(balance <= 0, "paid", IF(paid > 0, "part-paid", "open"))',
            outputType: "string",
          },
        },
      ],
    },
    {
      name: "school_payments",
      label: "Payments",
      icon: "banknote",
      settings: {
        managed: true,
        managed_by: ["school.payment.record"],
        allow_admin_write: true,
      },
      fields: [
        {
          name: "invoice_id",
          type: "relation",
          interface: "many_to_one",
          required: true,
          options: { relatedCollection: "school_fee_invoices" },
        },
        { name: "amount", type: "decimal", interface: "currency", required: true },
        {
          name: "method",
          type: "select",
          interface: "dropdown",
          options: {
            choices: [
              { text: "Cash", value: "cash" },
              { text: "Card", value: "card" },
              { text: "Transfer", value: "transfer" },
            ],
          },
        },
        { name: "paid_at", type: "datetime", interface: "datetime" },
        { name: "reference", type: "string" },
      ],
    },
    {
      name: "school_admissions",
      label: "Admissions",
      icon: "user-plus",
      fields: [
        { name: "applicant_name", type: "string", required: true },
        { name: "guardian_email", type: "string", interface: "email" },
        { name: "guardian_phone", type: "string", interface: "phone" },
        {
          name: "status",
          type: "select",
          interface: "dropdown",
          options: {
            choices: [
              { text: "New", value: "new" },
              { text: "Reviewing", value: "reviewing" },
              { text: "Accepted", value: "accepted" },
              { text: "Rejected", value: "rejected" },
            ],
          },
        },
        { name: "notes", type: "text", interface: "textarea" },
      ],
    },
  ],
  roles: [
    {
      name: "Teacher",
      description: "Class teacher: attendance, assessments and grades.",
      permissions: [
        { collection: "school_classes", action: "read", fields: ["*"] },
        { collection: "school_students", action: "read", fields: ["*"] },
        { collection: "school_attendance", action: "read", fields: ["*"] },
        { collection: "school_attendance", action: "create", fields: ["*"] },
        { collection: "school_attendance", action: "update", fields: ["*"] },
        { collection: "school_assessments", action: "read", fields: ["*"] },
        { collection: "school_grades", action: "read", fields: ["*"] },
        { collection: "school_grades", action: "create", fields: ["*"] },
        { collection: "school_grades", action: "update", fields: ["*"] },
        { collection: "school_timetable", action: "read", fields: ["*"] },
        { collection: "school_timetable", action: "create", fields: ["*"] },
        { collection: "school_timetable", action: "update", fields: ["*"] },
      ],
    },
    {
      name: "Parent",
      description: "Portal role scoped to the guardian's own children.",
      permissions: [
        {
          collection: "school_students",
          action: "read",
          fields: ["*"],
          filter: parentScope("id"),
        },
        {
          collection: "school_classes",
          action: "read",
          fields: ["*"],
        },
        {
          collection: "school_attendance",
          action: "read",
          fields: ["*"],
          filter: parentScope("student_id"),
        },
        {
          collection: "school_grades",
          action: "read",
          fields: ["*"],
          filter: parentScope("student_id"),
        },
        {
          collection: "school_fee_invoices",
          action: "read",
          fields: ["*"],
          filter: parentScope("student_id"),
        },
        {
          collection: "school_assessments",
          action: "read",
          fields: ["*"],
        },
      ],
    },
    {
      name: "Student",
      description: "Portal role scoped to one student record.",
      permissions: [
        {
          collection: "school_students",
          action: "read",
          fields: ["*"],
          filter: studentScope("id"),
        },
        { collection: "school_classes", action: "read", fields: ["*"] },
        { collection: "school_assessments", action: "read", fields: ["*"] },
        {
          collection: "school_attendance",
          action: "read",
          fields: ["*"],
          filter: studentScope("student_id"),
        },
        {
          collection: "school_grades",
          action: "read",
          fields: ["*"],
          filter: studentScope("student_id"),
        },
        {
          collection: "school_fee_invoices",
          action: "read",
          fields: ["*"],
          filter: studentScope("student_id"),
        },
        {
          collection: "school_timetable",
          action: "read",
          fields: ["*"],
          filter: {
            match: "all",
            conditions: [
              {
                field: "class_id",
                operator: "_eq",
                value: "$portal.link.class_id",
              },
            ],
          },
        },
      ],
    },
    {
      name: "Cashier",
      description: "Fees and payments.",
      permissions: [
        { collection: "school_students", action: "read", fields: ["*"] },
        { collection: "school_fee_invoices", action: "read", fields: ["*"] },
        { collection: "school_fee_invoices", action: "create", fields: ["*"] },
        { collection: "school_fee_invoices", action: "update", fields: ["*"] },
        { collection: "school_payments", action: "read", fields: ["*"] },
        { collection: "school_payments", action: "create", fields: ["*"] },
      ],
    },
    {
      name: "Principal",
      description: "School-wide read access and approvals.",
      permissions: [
        { collection: "school_classes", action: "read", fields: ["*"] },
        { collection: "school_staff", action: "read", fields: ["*"] },
        { collection: "school_guardians", action: "read", fields: ["*"] },
        { collection: "school_students", action: "read", fields: ["*"] },
        { collection: "school_enrollments", action: "read", fields: ["*"] },
        { collection: "school_attendance", action: "read", fields: ["*"] },
        { collection: "school_assessments", action: "read", fields: ["*"] },
        { collection: "school_grades", action: "read", fields: ["*"] },
        { collection: "school_fee_invoices", action: "read", fields: ["*"] },
        { collection: "school_payments", action: "read", fields: ["*"] },
        { collection: "school_admissions", action: "read", fields: ["*"] },
        { collection: "school_admissions", action: "update", fields: ["*"] },
        { collection: "school_timetable", action: "read", fields: ["*"] },
      ],
    },
  ],
  apps: [
    {
      name: "School",
      slug: "school",
      description: "Students, classes, attendance, grades, fees and admissions.",
      icon: "graduation-cap",
      pages: [
        {
          name: "Dashboard",
          type: "dashboard",
          settings: {
            dashboard_reports: [
              "Enrollment by class",
              "Attendance by status",
              "Outstanding fees",
            ],
          },
        },
        { name: "Students", type: "list", collection: "school_students" },
        { name: "Student", type: "detail", collection: "school_students" },
        { name: "New student", type: "form", collection: "school_students" },
        { name: "Classes", type: "list", collection: "school_classes" },
        { name: "Class", type: "detail", collection: "school_classes" },
        { name: "New class", type: "form", collection: "school_classes" },
        { name: "Attendance", type: "list", collection: "school_attendance" },
        { name: "Attendance grid", type: "custom", settings: { extension: "school_attendance" } },
        { name: "Attendance record", type: "detail", collection: "school_attendance" },
        { name: "New attendance", type: "form", collection: "school_attendance" },
        { name: "Assessments", type: "list", collection: "school_assessments" },
        { name: "Assessment", type: "detail", collection: "school_assessments" },
        { name: "New assessment", type: "form", collection: "school_assessments" },
        { name: "Grades", type: "list", collection: "school_grades" },
        { name: "Gradebook", type: "custom", settings: { extension: "school_gradebook" } },
        { name: "Grade", type: "detail", collection: "school_grades" },
        { name: "New grade", type: "form", collection: "school_grades" },
        { name: "Timetable", type: "list", collection: "school_timetable" },
        { name: "Timetable grid", type: "custom", settings: { extension: "school_timetable_view" } },
        { name: "Timetable entry", type: "form", collection: "school_timetable" },
        { name: "Fees", type: "list", collection: "school_fee_invoices" },
        { name: "Fee invoice", type: "detail", collection: "school_fee_invoices" },
        { name: "New fee invoice", type: "form", collection: "school_fee_invoices" },
        { name: "Payments", type: "list", collection: "school_payments" },
        { name: "Payment", type: "detail", collection: "school_payments" },
        { name: "New payment", type: "form", collection: "school_payments" },
        { name: "Admissions", type: "list", collection: "school_admissions" },
        { name: "Admission", type: "detail", collection: "school_admissions" },
        { name: "New admission", type: "form", collection: "school_admissions" },
      ],
      menu: [
        { label: "Dashboard", page: "Dashboard" },
        { label: "Students", page: "Students" },
        { label: "Classes", page: "Classes" },
        { label: "Attendance", page: "Attendance" },
        { label: "Attendance grid", page: "Attendance grid" },
        { label: "Assessments", page: "Assessments" },
        { label: "Grades", page: "Grades" },
        { label: "Gradebook", page: "Gradebook" },
        { label: "Timetable", page: "Timetable" },
        { label: "Timetable grid", page: "Timetable grid" },
        { label: "Fees", page: "Fees" },
        { label: "Payments", page: "Payments" },
        { label: "Admissions", page: "Admissions" },
      ],
      access: [
        { role: "Teacher", access: "edit" },
        { role: "Principal", access: "edit" },
        { role: "Cashier", access: "edit" },
      ],
    },
    {
      name: "Parent portal",
      slug: "parents",
      description: "Parent access to children, attendance, grades and fees.",
      icon: "heart-handshake",
      pages: [
        {
          name: "My children",
          type: "list",
          collection: "school_students",
          audience: "portal",
        },
        {
          name: "Attendance",
          type: "list",
          collection: "school_attendance",
          audience: "portal",
        },
        {
          name: "Grades",
          type: "list",
          collection: "school_grades",
          audience: "portal",
        },
        {
          name: "Fees",
          type: "list",
          collection: "school_fee_invoices",
          audience: "portal",
        },
      ],
      menu: [
        { label: "Children", page: "My children" },
        { label: "Attendance", page: "Attendance" },
        { label: "Grades", page: "Grades" },
        { label: "Fees", page: "Fees" },
      ],
      access: [{ role: "Parent", access: "view" }],
    },
    {
      name: "Student portal",
      slug: "student",
      description: "Student access to timetable, attendance, grades and fees.",
      icon: "graduation-cap",
      pages: [
        {
          name: "My attendance",
          type: "list",
          collection: "school_attendance",
          audience: "portal",
        },
        {
          name: "My grades",
          type: "list",
          collection: "school_grades",
          audience: "portal",
        },
        {
          name: "My fees",
          type: "list",
          collection: "school_fee_invoices",
          audience: "portal",
        },
        {
          name: "My timetable",
          type: "custom",
          audience: "portal",
          settings: { extension: "school_timetable_view" },
        },
      ],
      menu: [
        { label: "Attendance", page: "My attendance" },
        { label: "Grades", page: "My grades" },
        { label: "Fees", page: "My fees" },
        { label: "Timetable", page: "My timetable" },
      ],
      access: [{ role: "Student", access: "view" }],
    },
  ],
  reports: [
    {
      name: "Enrollment by class",
      collection: "school_students",
      type: "bar",
      config: { group_by: "class_id", aggregate: "count", limit: 500 },
    },
    {
      name: "Attendance by status",
      collection: "school_attendance",
      type: "bar",
      config: { group_by: "status", aggregate: "count", limit: 500 },
    },
    {
      name: "Outstanding fees",
      collection: "school_fee_invoices",
      type: "number",
      config: { aggregate: "sum", aggregate_field: "balance", limit: 5000 },
    },
    {
      name: "Grade distribution",
      collection: "school_grades",
      type: "bar",
      config: { group_by: "grade", aggregate: "count", limit: 500 },
    },
    {
      name: "Fee payments",
      collection: "school_payments",
      type: "table",
      config: {
        columns: ["invoice_id", "amount", "method", "paid_at", "reference"],
        sort_field: "paid_at",
        sort_direction: "desc",
        limit: 500,
      },
    },
    {
      name: "Fee balances",
      collection: "school_fee_invoices",
      type: "table",
      config: {
        columns: ["invoice_no", "student_id", "term", "amount", "paid", "balance"],
        limit: 500,
      },
    },
  ],
  prints: [
    {
      name: "Fee invoice",
      collection: "school_fee_invoices",
      settings: { title: "Invoice {{ invoice_no }}" },
      body: `<article class="print-document">
  <header class="print-header">
    <div><p class="print-kicker">School fees</p><h1>Invoice {{ invoice_no }}</h1></div>
    <img class="print-qr" src="{{_qr}}" alt="QR code" />
  </header>
  <dl class="print-fields">{{_fields}}</dl>
  <footer class="print-footer">Pay the balance before the end of term.</footer>
</article>`,
    },
    {
      name: "Student record",
      collection: "school_students",
      settings: { title: "Student {{ admission_no }}" },
      body: `<article class="print-document">
  <header class="print-header">
    <div><p class="print-kicker">Student record</p><h1>{{ first_name }} {{ last_name }}</h1></div>
    <img class="print-qr" src="{{_qr}}" alt="QR code" />
  </header>
  <dl class="print-fields">{{_fields}}</dl>
</article>`,
    },
    {
      name: "Payment receipt",
      collection: "school_payments",
      settings: { title: "Payment receipt {{ id }}" },
      body: `<article class="print-document">
  <header class="print-header">
    <div><p class="print-kicker">School fees</p><h1>Payment receipt</h1></div>
    <img class="print-qr" src="{{_qr}}" alt="QR code" />
  </header>
  <dl class="print-fields">{{_fields}}</dl>
  <footer class="print-footer">Keep this receipt for your records.</footer>
</article>`,
    },
    {
      name: "Grade slip",
      collection: "school_grades",
      settings: { title: "Grade slip {{ id }}" },
      body: `<article class="print-document">
  <header class="print-header">
    <div><p class="print-kicker">Assessment</p><h1>Grade slip</h1></div>
    <img class="print-qr" src="{{_qr}}" alt="QR code" />
  </header>
  <dl class="print-fields">{{_fields}}</dl>
</article>`,
    },
  ],
  forms: [
    {
      name: "School admission application",
      collection: "school_admissions",
      fields: [
        "applicant_name",
        "guardian_email",
        "guardian_phone",
        "notes",
      ],
      settings: {
        title: "Admission application",
        description: "Apply for a place at the school.",
        submit_label: "Submit application",
        success_message: "We received the application. The school will contact you.",
      },
    },
  ],
  flows: [
    {
      name: "School admission approval",
      description: "Create an approval task when an admission is submitted.",
      trigger: "event",
      options: {
        type: "action",
        collections: ["school_admissions"],
        actions: ["create"],
      },
      status: "active",
      operations: [
        {
          id: "approve",
          name: "Approve admission",
          key: "approval",
          type: "approval",
          options: {
            title: "Approve school admission",
            description: "Review the admission and approve or reject it.",
            assignee_kind: "role",
            assignee_role: "Principal",
            due_hours: 72,
            collection: "school_admissions",
            key: "{{ $trigger.key }}",
          },
          resolve: "accept",
          reject: null,
        },
        {
          id: "accept",
          name: "Mark accepted",
          key: "accepted",
          type: "item-update",
          options: {
            collection: "school_admissions",
            key: "{{ $trigger.key }}",
            payload: { status: "accepted" },
          },
        },
      ],
      root: "approve",
    },
  ],
  samples: [
    {
      collection: "school_classes",
      rows: [
        { name: "Grade 1", academic_year: "2026", room: "A1" },
        { name: "Grade 2", academic_year: "2026", room: "A2" },
      ],
    },
    {
      collection: "school_staff",
      rows: [
        { name: "Ada Teacher", email: "teacher@example.com", job_title: "Class teacher" },
      ],
    },
  ],
};
