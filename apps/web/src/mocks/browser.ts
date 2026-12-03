/**
 * MSW in the browser (development only): lets the frontend run against mocked API responses
 * built from the API document's examples. Run `npx msw init public` once to create the worker.
 */
import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";

export const worker = setupWorker(...handlers);
