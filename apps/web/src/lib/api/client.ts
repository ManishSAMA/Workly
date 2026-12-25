/**
 * The one fetch wrapper every feature's api.ts uses (SAD §12.11, Folder Structure §9.5).
 *
 * 1. Adds Authorization (access token from memory), Accept-Language and a correlation ID.
 * 2. Commands (POST/PUT/PATCH/DELETE) get an Idempotency-Key unless the caller passes one.
 * 3. If the access token expires within 60 s it refreshes first (API §4.3 step 3).
 *    On 401 AUTH_EXPIRED it refreshes once and retries once; a second 401 signs out.
 *    A FormData body (a picture) goes out as multipart; everything else as JSON.
 * 4. Non-2xx responses become ApiError (parsed error envelope).
 */
import { env } from "@/lib/env";
import { refreshSession } from "@/lib/auth/refresh";
import { sessionStore } from "@/lib/auth/session-store";
import { ApiError } from "./errors";
import { newIdempotencyKey } from "./idempotency";

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  idempotencyKey?: string;
  locale?: string;
  signal?: AbortSignal;
};

export async function apiFetch<T>(path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
  const method = opts.method ?? "GET";
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Language": opts.locale ?? (typeof document === "undefined" ? "en" : document.documentElement.lang || "en"),
    "X-Correlation-ID": crypto.randomUUID(),
  };
  let current = sessionStore.get();
  if (current && current.expiresAt - Date.now() < 60_000) current = await refreshSession();
  const token = current?.accessToken;
  if (token) headers.Authorization = `Bearer ${token}`;
  const multipart = opts.body instanceof FormData; // the browser writes its own Content-Type then
  if (opts.body !== undefined && !multipart) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["Idempotency-Key"] = opts.idempotencyKey ?? newIdempotencyKey();

  const res = await fetch(`${env.NEXT_PUBLIC_API_BASE}${path}`, {
    method,
    headers,
    body: multipart ? (opts.body as FormData) : opts.body === undefined ? undefined : JSON.stringify(opts.body),
    credentials: "include",
    signal: opts.signal,
  });

  if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;

  const error = await ApiError.fromResponse(res);
  if (error.status === 401 && error.code === "AUTH_EXPIRED" && !retried) {
    const session = await refreshSession();
    // Retry with the SAME idempotency key so a command is never applied twice.
    if (session) return apiFetch<T>(path, { ...opts, idempotencyKey: headers["Idempotency-Key"] }, true);
  }
  if (error.status === 401 && retried) sessionStore.signOut();
  throw error;
}
