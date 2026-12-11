import crypto from "node:crypto";
import { EtHttpError } from "@/engine/signals";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import type {
  CapabilityAppRef,
  CapabilityContext,
  CapabilityErrorCode,
  CapabilityPageRef,
} from "./types";

export class CapabilityError extends EtHttpError {
  code: CapabilityErrorCode;
  details?: unknown;
  constructor(
    code: CapabilityErrorCode,
    status: number,
    message: string,
    details?: unknown
  ) {
    super(status, message, code);
    this.code = code;
    this.details = details;
  }
}

export function request_id(): string {
  return crypto.randomUUID();
}

export function input_digest(value: unknown): string {
  let serialized = "";
  try {
    serialized = JSON.stringify(value ?? null);
  } catch {
    serialized = String(value);
  }
  return crypto.createHash("sha256").update(serialized).digest("hex");
}

export function capability_context(input: {
  principal: CmsPrincipal;
  app: CapabilityAppRef;
  page: CapabilityPageRef;
  profile?: unknown;
  requestId?: string;
  trustedWrite?: boolean;
}): CapabilityContext {
  return {
    principal: input.principal,
    app: input.app,
    page: input.page,
    profile: input.profile,
    requestId: input.requestId ?? request_id(),
    trustedWrite: input.trustedWrite === true,
    inputDigest: "",
  };
}

/** Map framework/store errors into capability error codes. */
export function capability_error(error: unknown): CapabilityError {
  if (error instanceof CapabilityError) return error;
  if (error instanceof EtHttpError) {
    const code: CapabilityErrorCode =
      error.code === "POLICY" ||
      error.code === "VALIDATION" ||
      error.code === "CONFLICT" ||
      error.code === "NOT_FOUND" ||
      error.code === "RATE_LIMIT"
        ? error.code
        : error.status === 401 || error.status === 403
          ? "POLICY"
          : error.status === 404
            ? "NOT_FOUND"
            : error.status === 409
              ? "CONFLICT"
              : error.status === 400 || error.status === 422
                ? "VALIDATION"
                : "INTERNAL";
    return new CapabilityError(code, error.status, error.message);
  }
  const message =
    error instanceof Error ? error.message : "The capability could not run.";
  return new CapabilityError("INTERNAL", 500, message);
}
