/**
 * ApiError: the parsed error envelope (API §6.1). UI code branches on `code`, never on `message`.
 */
export type ErrorEnvelope = {
  error: { code: string; message: string; fields: Record<string, string | number>; correlation_id: string };
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields: Record<string, string | number> = {},
    public readonly correlationId = "",
    public readonly retryAfter?: number, // seconds, from the Retry-After header on 429/503
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Build from a fetch Response, tolerating non-JSON bodies (e.g. a proxy's HTML 502 page). */
  static async fromResponse(res: Response): Promise<ApiError> {
    try {
      const body = (await res.json()) as ErrorEnvelope;
      const e = body.error;
      const retryAfter = Number(res.headers.get("Retry-After")) || undefined;
      return new ApiError(res.status, e.code, e.message, e.fields, e.correlation_id, retryAfter);
    } catch {
      return new ApiError(res.status, res.status >= 500 ? "INTERNAL_ERROR" : "HTTP_ERROR", res.statusText);
    }
  }
}
