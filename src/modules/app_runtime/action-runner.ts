import { EtHttpError } from "@/engine/signals";
import {
  assert_app_access,
  get_app_by_slug,
  get_app_page,
  page_allowed_by_grant,
} from "@/modules/cms/cms-apps";
import { authorize, row_matches_rule_group } from "@/modules/cms/cms-access";
import { get_record } from "@/modules/cms/cms-store";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import { principal_from_cms } from "@/modules/flows/flow-principal";
import { run_flow } from "@/modules/flows/flow-runner";
import { get_flow } from "@/modules/flows/flow-store";
import { action_visible, find_action, normalize_actions } from "./actions";
import { runHooks } from "./extensions";

export async function run_page_action(input: {
  principal: CmsPrincipal;
  appSlug: string;
  pageSlug: string;
  actionId: string;
  flowId: string;
  collection?: string | null;
  recordKey?: string | number | null;
}): Promise<{
  run_id: string;
  status: string;
  result: unknown;
  error: string | null;
}> {
  const app = await get_app_by_slug(input.appSlug);
  const grant = await assert_app_access(app, input.principal);
  const page = await get_app_page(app.id, input.pageSlug);
  if (!page_allowed_by_grant(page.id, grant)) {
    throw new EtHttpError(403, "You do not have access to this page.");
  }
  if (page.audience === "public") {
    throw new EtHttpError(403, "Public pages cannot run staff actions.");
  }
  const actions = normalize_actions(page.settings.actions);
  const action = find_action(actions, input.actionId);
  if (!action || !action_visible(action, input.principal)) {
    throw new EtHttpError(403, "This action is not available to you.");
  }
  if (action.type !== "flow" || !action.flow_id) {
    throw new EtHttpError(400, "This action is not a flow.");
  }
  if (action.flow_id !== input.flowId) {
    throw new EtHttpError(400, "The action flow does not match.");
  }
  if (input.collection && input.recordKey !== null && input.recordKey !== undefined) {
    const policy = await authorize(input.principal, input.collection, "read");
    const row = await get_record(input.collection, input.recordKey);
    if (
      !(await row_matches_rule_group(
        row,
        policy.filter,
        input.principal,
        input.collection
      ))
    ) {
      throw new EtHttpError(403, "This record is outside your access policy.");
    }
  }
  const flow = await get_flow(input.flowId);
  if (!flow) throw new EtHttpError(404, "Flow not found.");
  if (flow.status !== "active") {
    throw new EtHttpError(409, "This flow is not active.");
  }
  if (flow.trigger !== "manual") {
    throw new EtHttpError(400, "Only manual flows can be run from a page action.");
  }
  const flowPrincipal =
    input.principal.kind === "portal"
      ? {
          kind: "user" as const,
          user_id: input.principal.portal_user_id ?? null,
          role_id: input.principal.role.id,
          role_name: input.principal.role.name,
          admin: false,
          email: input.principal.user_email,
        }
      : principal_from_cms(input.principal);
  await runHooks("app.actionRun", {
    phase: "before",
    principal: input.principal,
    app,
    page,
    action,
    collection: input.collection ?? null,
    record_key: input.recordKey ?? null,
  });
  const result = await run_flow({
    flow,
    trigger: {
      type: "manual",
      collection: input.collection ?? undefined,
      key: input.recordKey ?? null,
      page_id: page.id,
      action_id: action.id,
    },
    principal: flowPrincipal,
  });
  await runHooks("app.actionRun", {
    phase: "after",
    principal: input.principal,
    app,
    page,
    action,
    collection: input.collection ?? null,
    record_key: input.recordKey ?? null,
    result,
  });
  return {
    run_id: result.run_id,
    status: result.status,
    result: result.result,
    error: result.error?.message ?? null,
  };
}
