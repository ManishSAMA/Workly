// k6: parallel selects on a 1-opening position must give exactly one success (HIRE-007).
// Skeleton until the hiring endpoints exist.
import http from "k6/http";

export const options = { vus: 20, iterations: 20 };
const BASE = __ENV.BASE_URL || "http://localhost:8000";

export default function () {
  http.get(`${BASE}/api/v1/health/live`);
}
