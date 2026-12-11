import { registerAppPage, registerAppWidget } from "@/modules/app_runtime/extensions";
import WelcomePage from "./welcome-page";
import SchoolAttendanceGrid from "./school-attendance";
import SchoolGradebook from "./school-gradebook";
import SchoolTimetableView from "./school-timetable";
import CrmPipeline from "./crm-pipeline";

registerAppPage({
  key: "welcome",
  name: "Welcome",
  component: WelcomePage,
});

registerAppPage({
  key: "school_attendance",
  name: "School attendance grid",
  component: SchoolAttendanceGrid,
});

registerAppPage({
  key: "school_gradebook",
  name: "School gradebook",
  component: SchoolGradebook,
});

registerAppPage({
  key: "school_timetable_view",
  name: "School timetable",
  component: SchoolTimetableView,
});

registerAppPage({
  key: "crm_pipeline",
  name: "CRM pipeline",
  component: CrmPipeline,
});

registerAppWidget({
  type: "callout",
  name: "Callout",
  render: ({ props }) => (
    <div className="bg-background p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Callout
      </p>
      <h3 className="mt-1 text-base font-semibold">
        {String(props.title ?? "Custom widget")}
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {String(props.text ?? "Registered from project code.")}
      </p>
    </div>
  ),
});
