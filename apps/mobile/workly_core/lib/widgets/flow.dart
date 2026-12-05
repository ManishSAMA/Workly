import 'dart:math';

import 'package:flutter/material.dart';

import '../theme/tokens.dart';

/// "Step 1 of 3 · about 30 seconds": a ruled progress bar for short multi-step flows.
class StepProgress extends StatelessWidget {
  const StepProgress({super.key, required this.step, required this.total, required this.label, this.hint});
  final int step, total; // step is 1-based
  final String label;
  final String? hint;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return Semantics(
      label: 'Step $step of $total: $label',
      excludeSemantics: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text('STEP $step OF $total', style: spec().copyWith(color: c.ink)),
              const SizedBox(width: 8),
              Expanded(child: Text(label, style: t.labelLarge)),
              if (hint != null) Text(hint!, style: t.labelSmall?.copyWith(color: c.mutedInk)),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              for (var i = 1; i <= total; i++) ...[
                if (i > 1) const SizedBox(width: 4),
                Expanded(
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 250),
                    height: 6,
                    decoration: BoxDecoration(
                      color: i <= step ? c.ink : c.stoneSoft,
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

/// The primary action pinned to the bottom, in the thumb zone. Use as Scaffold.bottomNavigationBar.
class BottomActionBar extends StatelessWidget {
  const BottomActionBar({super.key, required this.child, this.note});
  final Widget child;
  final Widget? note; // a line above the button (e.g. "4 plumbers active nearby")

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    return SafeArea(
      child: Container(
        padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
        decoration: BoxDecoration(
          color: c.page,
          border: Border(
            top: BorderSide(color: c.border, width: WorklyShape.border),
          ),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (note != null) ...[note!, const SizedBox(height: 8)],
            child,
          ],
        ),
      ),
    );
  }
}

/// "Finding workers near you": rings that grow out from a pin. Static with reduced motion.
class RadarSearch extends StatefulWidget {
  const RadarSearch({super.key, this.size = 180, this.icon = Icons.handyman});
  final double size;
  final IconData icon;

  @override
  State<RadarSearch> createState() => _RadarSearchState();
}

class _RadarSearchState extends State<RadarSearch> with SingleTickerProviderStateMixin {
  late final _ctl = AnimationController(vsync: this, duration: const Duration(milliseconds: 2400));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _ctl.value = 0.5;
    } else if (!_ctl.isAnimating) {
      _ctl.repeat();
    }
  }

  @override
  void dispose() {
    _ctl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    return ExcludeSemantics(
      child: SizedBox.square(
        dimension: widget.size,
        child: AnimatedBuilder(
          animation: _ctl,
          builder: (_, _) => CustomPaint(
            painter: _RadarPainter(progress: _ctl.value, ink: c.ink),
            child: Center(
              child: Container(
                width: 52,
                height: 52,
                decoration: BoxDecoration(color: c.ink, borderRadius: BorderRadius.circular(WorklyShape.control)),
                child: Icon(widget.icon, color: c.onInk),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _RadarPainter extends CustomPainter {
  _RadarPainter({required this.progress, required this.ink});
  final double progress;
  final Color ink;

  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    final maxR = size.width / 2;
    for (var i = 0; i < 3; i++) {
      final p = (progress + i / 3) % 1.0;
      final paint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5
        ..color = ink.withValues(alpha: (1 - p) * 0.6);
      canvas.drawCircle(center, 30 + p * (maxR - 30), paint);
    }
    // Sweep line
    final sweep = Paint()
      ..strokeWidth = 1.5
      ..color = ink.withValues(alpha: 0.35);
    final angle = progress * 2 * pi;
    canvas.drawLine(center, center + Offset(cos(angle), sin(angle)) * maxR, sweep);
  }

  @override
  bool shouldRepaint(_RadarPainter old) => old.progress != progress || old.ink != ink;
}

/// The closing moment: a green check that draws itself (green = verified), then the title.
class SuccessCheck extends StatefulWidget {
  const SuccessCheck({super.key, required this.title, this.subtitle, this.size = 88});
  final String title;
  final String? subtitle;
  final double size;

  @override
  State<SuccessCheck> createState() => _SuccessCheckState();
}

class _SuccessCheckState extends State<SuccessCheck> with SingleTickerProviderStateMixin {
  late final _ctl = AnimationController(vsync: this, duration: const Duration(milliseconds: 700));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _ctl.value = 1;
    } else if (_ctl.value == 0) {
      _ctl.forward();
    }
  }

  @override
  void dispose() {
    _ctl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return Semantics(
      label: '${widget.title}. ${widget.subtitle ?? ''}',
      excludeSemantics: true,
      child: Column(
        children: [
          AnimatedBuilder(
            animation: _ctl,
            builder: (_, _) {
              final pop = Curves.easeOutBack.transform(min(1, _ctl.value * 1.6));
              return Transform.scale(
                scale: 0.6 + 0.4 * pop,
                child: Container(
                  width: widget.size,
                  height: widget.size,
                  decoration: BoxDecoration(
                    color: c.green,
                    shape: BoxShape.circle,
                    border: Border.all(color: c.ink, width: WorklyShape.instantBorder),
                  ),
                  child: CustomPaint(
                    painter: _CheckPainter(progress: _ctl.value, color: c.onInk),
                  ),
                ),
              );
            },
          ),
          const SizedBox(height: 14),
          Text(widget.title, style: t.headlineSmall, textAlign: TextAlign.center),
          if (widget.subtitle != null) ...[
            const SizedBox(height: 4),
            Text(
              widget.subtitle!,
              style: t.bodyLarge?.copyWith(color: c.mutedInk),
              textAlign: TextAlign.center,
            ),
          ],
        ],
      ),
    );
  }
}

class _CheckPainter extends CustomPainter {
  _CheckPainter({required this.progress, required this.color});
  final double progress;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final draw = ((progress - 0.3) / 0.7).clamp(0.0, 1.0);
    if (draw == 0) return;
    final path = Path()
      ..moveTo(size.width * 0.28, size.height * 0.52)
      ..lineTo(size.width * 0.44, size.height * 0.67)
      ..lineTo(size.width * 0.73, size.height * 0.36);
    final metric = path.computeMetrics().first;
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = size.width * 0.09
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..color = color;
    canvas.drawPath(metric.extractPath(0, metric.length * draw), paint);
  }

  @override
  bool shouldRepaint(_CheckPainter old) => old.progress != progress;
}

/// "32 min" / "1 h 05 min" between two times.
String durationLabel(DateTime? from, DateTime? to) {
  if (from == null || to == null) return '';
  final d = to.difference(from);
  if (d.inMinutes < 60) return '${max(1, d.inMinutes)} min';
  return '${d.inHours} h ${(d.inMinutes % 60).toString().padLeft(2, '0')} min';
}
