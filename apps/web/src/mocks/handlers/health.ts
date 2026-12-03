/** MSW handlers for the health module, matching API §26 examples. One file per backend module. */
import { http, HttpResponse } from "msw";

export const healthHandlers = [
  http.get("*/api/v1/health/live", () => HttpResponse.json({ status: "ok" })),
];
