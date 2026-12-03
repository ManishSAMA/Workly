"use client";
/** /worker/assignments. Endpoint: GET /assignments */
import { AssignmentsList } from "./AssignmentsList";

export function WorkerAssignmentsScreen() {
  return <AssignmentsList role="WORKER" />;
}
