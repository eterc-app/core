import type { ZodType } from "zod";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import type { CmsPrincipal } from "@/modules/cms/cms-types";

export type CapabilityErrorCode =
  | "POLICY"
  | "VALIDATION"
  | "CONFLICT"
  | "NOT_FOUND"
  | "RATE_LIMIT"
  | "INTERNAL";

export interface CapabilityAppRef {
  id: string;
  slug: string;
  name?: string;
}

export interface CapabilityPageRef {
  id: string;
  slug: string;
  name?: string;
}

export interface CapabilityContext {
  principal: CmsPrincipal;
  app: CapabilityAppRef;
  page: CapabilityPageRef;
  /** Field mapping override. Validated by the capability when it accepts one. */
  profile?: unknown;
  requestId: string;
  /** True when the runner opened a trusted write scope for this call. */
  trustedWrite: boolean;
  /** Transaction handle when the capability declares `transaction: true`. */
  client?: IDatabaseAdapter;
  inputDigest: string;
}

export interface CapabilityInputField {
  key: string;
  label: string;
  type?: "text" | "number" | "boolean" | "json" | "relation" | "date";
  required?: boolean;
  help?: string;
  example?: unknown;
}

export interface CapabilityDefinition<I = unknown, O = unknown> {
  id: string;
  title: string;
  description?: string;
  pack: string;
  input: ZodType<I>;
  output?: ZodType<O>;
  inputFields?: CapabilityInputField[];
  /** Optional field-mapping schema (profile) for profile-driven capabilities. */
  profile?: ZodType;
  /** Collections the capability touches, for diagnostics and pack checks. */
  collections: string[];
  writes: boolean;
  /** True when the runner should open one transaction around `run`. */
  transaction: boolean;
  /** Optional capability-level role gate (role slug or id). Admin bypasses. */
  roles?: string[];
  audit?: boolean;
  authorize?(ctx: CapabilityContext, input: I): Promise<void>;
  /** Validate the field profile against the live collection schema. */
  validateProfile?(profile: unknown): Promise<void>;
  run(ctx: CapabilityContext, input: I): Promise<O>;
}

export interface CapabilityRunResult<O = unknown> {
  capability: string;
  data: O;
  request_id: string;
  duration_ms: number;
}
