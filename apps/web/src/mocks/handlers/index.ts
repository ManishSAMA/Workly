/** Every mock handler. Add each backend module's file here as its endpoints are mocked. */
import { healthHandlers } from "./health";

export const handlers = [...healthHandlers];
