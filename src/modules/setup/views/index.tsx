import type { EtViewProps } from "@/engine/views-registry";
import { SetupWizard, HelpMessage } from "../SetupWizard";

function SetupIndex({ data }: EtViewProps) {
  return (
    <main>
      <SetupWizard
        dbFile={String(data.dbFile ?? "")}
        appPath={String(data.appPath ?? "")}
      />
    </main>
  );
}

function SetupHelpMessage() {
  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-3xl bg-background p-6 shadow-none sm:p-8">
        <HelpMessage onBack={() => undefined} />
      </div>
    </main>
  );
}

function SetupDesktopRequired({ data }: EtViewProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-xl space-y-5 bg-background p-8">
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Eterc security
          </p>
          <h1 className="text-2xl font-semibold">Setup is handled by the desktop app</h1>
          <p className="text-sm text-muted-foreground">
            Web setup is disabled for this project. Open Eterc Studio to create
            the administrator account and initialize the database.
          </p>
        </div>
        <div className="rounded-lg border border-border bg-surface-subtle p-4 text-sm">
          <p className="font-medium">Project</p>
          <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
            {String(data.appPath ?? "")}
          </p>
          <p className="mt-3 font-medium">Database</p>
          <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
            {String(data.dbFile ?? "")}
          </p>
        </div>
        <div className="space-y-3 text-sm">
          <p>
            Local alternative: run{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              npm run admin:create
            </code>{" "}
            in the project terminal.
          </p>
          <a
            href="/login/login/et-admin"
            className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm"
          >
            Go to administrator login
          </a>
        </div>
        <p className="text-xs text-muted-foreground">
          To intentionally enable the web wizard on a trusted local machine, set{" "}
          <code>SETUP_WEB_ENABLED=true</code>.
        </p>
      </div>
    </main>
  );
}

export const views = {
  "setup/index": SetupIndex,
  "setup/help_message": SetupHelpMessage,
  "setup/desktop_required": SetupDesktopRequired,
};
