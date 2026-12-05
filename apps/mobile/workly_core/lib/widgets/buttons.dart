import 'package:flutter/material.dart';

import '../theme/tokens.dart';

enum _Tone { ink, marigold, surface, danger }

/// The Workshop Craft button: 1.5 px ink rule, hard (3,3) ink shadow, presses 2 px into it.
class _CraftButton extends StatefulWidget {
  const _CraftButton({
    required this.label,
    required this.onPressed,
    required this.tone,
    this.icon,
    this.busy = false,
    this.expand = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final _Tone tone;
  final IconData? icon;
  final bool busy, expand;

  @override
  State<_CraftButton> createState() => _CraftButtonState();
}

class _CraftButtonState extends State<_CraftButton> {
  bool _down = false;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final enabled = widget.onPressed != null && !widget.busy;
    final (bg, fg) = switch (widget.tone) {
      _Tone.ink => (c.ink, c.onInk),
      _Tone.marigold => (c.marigold, c.onMarigold),
      _Tone.surface => (c.surface, c.ink),
      _Tone.danger => (c.danger, c.onDanger),
    };
    final pressed = _down && enabled;
    final shift = pressed ? const Offset(2, 2) : Offset.zero;
    final label = Text(widget.label, style: Theme.of(context).textTheme.labelLarge?.copyWith(color: fg));
    final child = widget.busy
        ? SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: fg))
        : widget.icon == null
        ? label
        : Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(widget.icon, size: 20, color: fg),
              const SizedBox(width: 8),
              Flexible(child: label),
            ],
          );

    return Semantics(
      button: true,
      enabled: enabled,
      label: widget.label,
      excludeSemantics: true,
      child: GestureDetector(
        onTapDown: (_) => setState(() => _down = true),
        onTapCancel: () => setState(() => _down = false),
        onTapUp: (_) => setState(() => _down = false),
        onTap: enabled ? widget.onPressed : null,
        child: AnimatedOpacity(
          duration: const Duration(milliseconds: 120),
          opacity: enabled || widget.busy ? 1 : 0.45,
          child: Transform.translate(
            offset: shift,
            child: Container(
              constraints: const BoxConstraints(minHeight: WorklyShape.touch, minWidth: WorklyShape.touch),
              width: widget.expand ? double.infinity : null,
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
              decoration: BoxDecoration(
                color: bg,
                borderRadius: BorderRadius.circular(WorklyShape.control),
                border: Border.all(color: enabled || widget.busy ? c.ink : c.border, width: WorklyShape.border),
                boxShadow: pressed || !enabled ? null : [BoxShadow(color: c.ink, offset: WorklyShape.shadow)],
              ),
              child: widget.expand ? Center(heightFactor: 1, child: child) : child,
            ),
          ),
        ),
      ),
    );
  }
}

/// Primary action: ink.
class PrimaryButton extends StatelessWidget {
  const PrimaryButton(this.label, {super.key, this.onPressed, this.icon, this.busy = false, this.expand = true});
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool busy, expand;
  @override
  Widget build(BuildContext context) =>
      _CraftButton(label: label, onPressed: onPressed, tone: _Tone.ink, icon: icon, busy: busy, expand: expand);
}

/// Marigold: only for posting or accepting instant work (DESIGN.md "keep marigold rare").
class AccentButton extends StatelessWidget {
  const AccentButton(this.label, {super.key, this.onPressed, this.icon, this.busy = false, this.expand = true});
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool busy, expand;
  @override
  Widget build(BuildContext context) =>
      _CraftButton(label: label, onPressed: onPressed, tone: _Tone.marigold, icon: icon, busy: busy, expand: expand);
}

/// Surface with an ink rule.
class SecondaryButton extends StatelessWidget {
  const SecondaryButton(this.label, {super.key, this.onPressed, this.icon, this.busy = false, this.expand = true});
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool busy, expand;
  @override
  Widget build(BuildContext context) =>
      _CraftButton(label: label, onPressed: onPressed, tone: _Tone.surface, icon: icon, busy: busy, expand: expand);
}

class DangerButton extends StatelessWidget {
  const DangerButton(this.label, {super.key, this.onPressed, this.icon, this.busy = false, this.expand = true});
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool busy, expand;
  @override
  Widget build(BuildContext context) =>
      _CraftButton(label: label, onPressed: onPressed, tone: _Tone.danger, icon: icon, busy: busy, expand: expand);
}
