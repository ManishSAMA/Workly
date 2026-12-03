// k6: worker search under load. Skeleton until GET /workers/search exists.
import http from "k6/http";
import { check } from "k6";

export const options = { vus: 20, duration: "30s" };
const BASE = __ENV.BASE_URL || "http://localhost:8000";

export default function () {
  const res = http.get(`${BASE}/api/v1/health/live`);
  check(res, { "status 200": (r) => r.status === 200 });
}
