import 'package:flutter/material.dart';

import '../theme/tokens.dart';

enum TagTone { neutral, ink, marigold, green, terracotta, danger }

/// A spec tag: mono, uppercase, ruled box. `₹800/JOB · 1.4 KM · 01:48`.
class SpecTag extends StatelessWidget {
  const SpecTag(this.text, {super.key, this.tone = TagTone.neutral, this.icon});
  final String text;
  final TagTone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final (bg, fg, rule) = switch (tone) {
      TagTone.neutral => (c.surface, c.ink, c.ink),
      TagTone.ink => (c.ink, c.onInk, c.ink),
      TagTone.marigold => (c.marigold, c.onMarigold, c.ink),
      TagTone.green => (c.surface, c.green, c.green),
      TagTone.terracotta => (c.surface, c.terracotta, c.terracotta),
      TagTone.danger => (c.surface, c.danger, c.danger),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(WorklyShape.tag),
        border: Border.all(color: rule, width: WorklyShape.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[Icon(icon, size: 12, color: fg), const SizedBox(width: 4)],
          Text(text.toUpperCase(), style: spec().copyWith(color: fg)),
        ],
      ),
    );
  }
}

/// Job/assignment status as a spec tag with plain words.
class StatusBadge extends StatelessWidget {
  const StatusBadge(this.status, {super.key, this.forWorker = false, this.instant = true});

  /// Project and regular jobs wait for applications: no marigold (marigold = instant only).
  final bool instant;
  final String status;

  /// The partner app words some states from the worker's side.
  final bool forWorker;
  static const workerLabels = {'CONFIRMED': 'Go to client', 'COMPLETION_PENDING': 'Waiting for client'};

  static const labels = {
    'DRAFT': 'Draft',
    'OPEN': 'Finding worker',
    'PARTIALLY_FILLED': 'Finding worker',
    'FILLED': 'Worker hired',
    'CONFIRMED': 'On the way',
    'IN_PROGRESS': 'Work in progress',
    'COMPLETION_PENDING': 'Check the work',
    'COMPLETED': 'Completed',
    'CLOSED': 'Closed',
    'CANCELLED': 'Cancelled',
    'EXPIRED': 'Expired',
  };

  @override
  Widget build(BuildContext context) {
    if (!instant && (status == 'OPEN' || status == 'PARTIALLY_FILLED')) {
      return SpecTag(status == 'OPEN' ? 'Taking applications' : 'Partly hired', tone: TagTone.ink);
    }
    final tone = switch (status) {
      'OPEN' || 'PARTIALLY_FILLED' || 'COMPLETION_PENDING' => TagTone.marigold, // needs attention now
      'CONFIRMED' || 'IN_PROGRESS' || 'FILLED' => TagTone.ink,
      'COMPLETED' => TagTone.green,
      'CANCELLED' || 'EXPIRED' => TagTone.danger,
      _ => TagTone.neutral,
    };
    return SpecTag((forWorker ? workerLabels[status] : null) ?? labels[status] ?? status, tone: tone);
  }
}

/// A person without a photo: initials in a ruled mono tile. Never a drawn face (DESIGN.md).
class InitialsTile extends StatelessWidget {
  const InitialsTile(this.name, {super.key, this.size = 48});
  final String? name;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final parts = (name ?? '?').trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    final initials = parts.isEmpty ? '?' : parts.take(2).map((p) => p[0].toUpperCase()).join();
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: c.surface2,
        borderRadius: BorderRadius.circular(WorklyShape.control),
        border: Border.all(color: c.ink, width: WorklyShape.border),
      ),
      child: Text(
        initials,
        style: spec(size: size * 0.32).copyWith(color: c.ink),
      ),
    );
  }
}

/// A card with the stone rule (or ink + hard shadow when [strong], as for the instant job card).
class CraftCard extends StatelessWidget {
  const CraftCard({
    super.key,
    required this.child,
    this.strong = false,
    this.padding = const EdgeInsets.all(16),
    this.onTap,
    this.color,
  });
  final Widget child;
  final bool strong;
  final EdgeInsets padding;
  final VoidCallback? onTap;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final box = Container(
      width: double.infinity,
      padding: padding,
      decoration: BoxDecoration(
        color: color ?? c.surface,
        borderRadius: BorderRadius.circular(WorklyShape.card),
        border: Border.all(
          color: strong ? c.ink : c.border,
          width: strong ? WorklyShape.instantBorder : WorklyShape.border,
        ),
        boxShadow: strong ? [BoxShadow(color: c.ink, offset: WorklyShape.shadow)] : null,
      ),
      child: child,
    );
    if (onTap == null) return box;
    return Material(
      color: Colors.transparent,
      child: InkWell(borderRadius: BorderRadius.circular(WorklyShape.card), onTap: onTap, child: box),
    );
  }
}
