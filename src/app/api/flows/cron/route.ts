import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { verify_cron_secret } from "@/modules/flows/flow-secrets";
import { tick_schedules } from "@/modules/flows/flow-scheduler";
import { drain_flow_queue } from "@/modules/flows/flow-queue";
import { recover_stale_flow_jobs } from "@/modules/flows/flow-store";
import { resume_due_waits } from "@/modules/flows/flow-runner";
import { process_task_reminders } from "@/modules/flows/flow-approval";
import { publish_due_site_pages } from "@/modules/site/site-store";

export const maxDuration = 60;

function supplied_secret(request: NextRequest): string | null {
  const direct = request.headers.get("x-et-cron-secret");
  if (direct) return direct;
  const authorization = request.headers.get("authorization");
  if (authorization?.toLowerCase().startsWith("bearer ")) {
    return authorization.slice(7).trim();
  }
  return null;
}

async function run(request: NextRequest): Promise<NextResponse> {
  await connection();
  if (!verify_cron_secret(supplied_secret(request))) {
    return NextResponse.json(
      {
        error:
          "Set FLOW_CRON_SECRET and send it as a Bearer token or x-et-cron-secret header.",
      },
      { status: 503 }
    );
  }

  const recovered = await recover_stale_flow_jobs();
  const schedules = await tick_schedules();
  const queue = await drain_flow_queue(20);
  const waits = await resume_due_waits(20);
  const reminders = await process_task_reminders();
  const sitePages = await publish_due_site_pages();
  return NextResponse.json({
    ok: true,
    recovered,
    schedules,
    queue,
    waits,
    reminders,
    sitePages,
    checked_at: new Date().toISOString(),
  });
}

export function GET(request: NextRequest) {
  return run(request);
}
export function POST(request: NextRequest) {
  return run(request);
}
