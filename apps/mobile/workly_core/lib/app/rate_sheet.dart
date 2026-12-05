import 'package:flutter/material.dart';

import '../workly_core.dart';

/// Overall stars (required), optional sub-scores and a comment. Returns true when it was sent.
/// [dimensions] are the API codes for this direction with their labels:
/// client rates worker: quality, punctuality, behaviour; worker rates client: behaviour,
/// fair_treatment, workplace_safety.
Future<bool?> showRateSheet(
  BuildContext context, {
  required String assignmentId,
  required String name,
  required Map<String, String> dimensions,
}) => showModalBottomSheet<bool>(
  context: context,
  isScrollControlled: true,
  builder: (_) => _RateSheet(assignmentId: assignmentId, name: name, dimensions: dimensions),
);

class _RateSheet extends StatefulWidget {
  const _RateSheet({required this.assignmentId, required this.name, required this.dimensions});
  final String assignmentId, name;
  final Map<String, String> dimensions;
  @override
  State<_RateSheet> createState() => _RateSheetState();
}

class _RateSheetState extends State<_RateSheet> {
  int _overall = 0;
  final _scores = <String, int>{};
  final _comment = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() => _busy = true);
    try {
      await AppScope.of(context).api
          .review(widget.assignmentId, overall: _overall, comment: _comment.text, scores: _scores);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final name = widget.name;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Rate $name', style: t.headlineSmall),
            const SizedBox(height: 12),
            Text('Overall', style: t.titleSmall),
            RatingStars(
              value: _overall.toDouble(),
              size: 36,
              label: 'Overall',
              onChanged: (n) => setState(() => _overall = n),
            ),
            const SizedBox(height: 8),
            for (final MapEntry(key: code, value: label) in widget.dimensions.entries) ...[
              Text(label, style: t.labelMedium),
              RatingStars(
                value: (_scores[code] ?? 0).toDouble(),
                size: 28,
                label: label,
                onChanged: (n) => setState(() => _scores[code] = n),
              ),
            ],
            const SizedBox(height: 8),
            TextField(
              controller: _comment,
              maxLength: 500,
              maxLines: 3,
              minLines: 1,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(labelText: 'Comment (optional)'),
            ),
            const SizedBox(height: 12),
            PrimaryButton('Send rating', busy: _busy, onPressed: _overall == 0 ? null : _send),
          ],
        ),
      ),
    );
  }
}
