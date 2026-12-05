import 'package:flutter/material.dart';
import 'package:workly_core/workly_core.dart';

import '../tracker/client_assignment_screen.dart';
import 'project_job_screen.dart';

/// Instant jobs open the live tracker; project and regular jobs open the hiring screen.
Future<void> openJob(BuildContext context, Job job) => Navigator.of(context).push(
  MaterialPageRoute<void>(
    builder: (_) => job.isInstant ? ClientAssignmentScreen(jobId: job.id) : ProjectJobScreen(jobId: job.id),
  ),
);

Future<void> openJobById(BuildContext context, String jobId) async {
  try {
    final job = await AppScope.of(context).api.job(jobId);
    if (context.mounted) await openJob(context, job);
  } catch (e) {
    if (context.mounted) showError(context, e);
  }
}

/// One hired worker (from a notification or the hiring screen).
Future<void> openAssignment(BuildContext context, String assignmentId) async {
  try {
    final a = await AppScope.of(context).api.assignment(assignmentId);
    if (!context.mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ClientAssignmentScreen(jobId: a.jobId, assignmentId: a.id),
      ),
    );
  } catch (e) {
    if (context.mounted) showError(context, e);
  }
}
