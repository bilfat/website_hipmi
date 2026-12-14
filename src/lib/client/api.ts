/**
 * Typed client error surfaced by `apiFetch` when an API route responds with
 * `{ ok: false, error: { code, message, details } }` or a non-2xx HTTP status.
 */
export class ClientApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ClientApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiFetchInit extends Omit<RequestInit, "body"> {
  body?: BodyInit | Record<string, unknown> | unknown[] | null;
  skipGlobalMutationEvent?: boolean;
}

interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

function isBinaryOrFormBody(body: unknown): body is BodyInit {
  if (typeof FormData !== "undefined" && body instanceof FormData) return true;
  if (typeof Blob !== "undefined" && body instanceof Blob) return true;
  if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) {
    return true;
  }
  if (typeof ArrayBuffer !== "undefined" && body instanceof ArrayBuffer) {
    return true;
  }
  if (typeof ArrayBuffer !== "undefined" && ArrayBuffer.isView(body)) {
    return true;
  }
  if (
    typeof ReadableStream !== "undefined" &&
    body instanceof ReadableStream
  ) {
    return true;
  }
  return false;
}

/**
 * Validate a relative internal redirect target to prevent open redirects.
 */
export function sanitizeNextPath(
  path: string | null | undefined,
  fallback = "/personal/dashboard",
): string {
  if (
    typeof path === "string" &&
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.startsWith("/\\") &&
    !/[\u0000-\u001f\u007f]/.test(path)
  ) {
    return path;
  }
  return fallback;
}

/**
 * Fetch wrapper for `/api/v1/*` endpoints enforcing canonical `{ ok, data, error }`
 * envelope parsing and throwing `ClientApiError` on failures.
 */
export async function apiFetch<T>(
  path: string,
  init?: ApiFetchInit,
): Promise<T> {
  const startedAt = typeof performance !== "undefined" ? performance.now() : 0;
  const method = (init?.method ?? "GET").toUpperCase();
  const { skipGlobalMutationEvent, body: rawBody, ...restInit } = init ?? {};
  const headers = new Headers(restInit.headers);
  let preparedBody: BodyInit | null | undefined;

  if (rawBody === undefined || rawBody === null) {
    preparedBody = rawBody;
  } else if (isBinaryOrFormBody(rawBody)) {
    preparedBody = rawBody;
  } else if (typeof rawBody === "string") {
    preparedBody = rawBody;
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
  } else {
    preparedBody = JSON.stringify(rawBody);
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
  }

  try {
    const response = await fetch(path, {
      ...restInit,
      headers,
      body: preparedBody,
      credentials: restInit.credentials ?? "same-origin",
    });

    let payload: ApiEnvelope<T> | null = null;
    try {
      payload = (await response.json()) as ApiEnvelope<T>;
    } catch {
      payload = null;
    }

    if (!response.ok || !payload || payload.ok !== true) {
      const errObj =
        payload && typeof payload === "object" && payload.error
          ? payload.error
          : undefined;
      const code =
        typeof errObj?.code === "string" && errObj.code.length > 0
          ? errObj.code
          : response.status === 401
            ? "UNAUTHORIZED"
            : "API_ERROR";
      const message =
        typeof errObj?.message === "string" && errObj.message.length > 0
          ? errObj.message
          : `Permintaan gagal (HTTP ${response.status})`;
      throw new ClientApiError(response.status, code, message, errObj?.details);
    }

    if (
      typeof window !== "undefined" &&
      !skipGlobalMutationEvent &&
      !["GET", "HEAD", "OPTIONS"].includes(method)
    ) {
      const routeGroup = path.match(/^\/api\/v1\/([a-z-]+)/)?.[1] ?? "other";
      window.dispatchEvent(new CustomEvent("hipmi:api-mutation", { detail: routeGroup }));
    }
    return payload.data as T;
  } finally {
    if (typeof window !== "undefined" && typeof performance !== "undefined") {
      // Keep query strings, IDs, reservation IDs and ticket tokens out of timing names.
      const routeGroup = path.match(/^\/api\/v1\/([a-z-]+)/)?.[1] ?? "other";
      performance.measure(`hipmi-api:${method}:${routeGroup}`, {
        start: startedAt,
        end: performance.now(),
      });
    }
  }
}
