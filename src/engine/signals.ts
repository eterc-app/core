/**
 * Framework signals — loosely-coupled error/redirect carriers thrown by
 * controller code and translated by the dispatcher (HTTP status pages and
 * Next.js redirects).
 */

export class EtHttpError extends Error {
  status: number;
  /** Stable machine-readable code for API/XHR clients. */
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Thrown by redirect(); the dispatcher converts it into a real redirect. */
export class EtRedirectSignal {
  url: string;
  constructor(url: string) {
    this.url = url;
  }
}
