import 'package:flutter/material.dart';

import '../theme/tokens.dart';

/// Stars for display (onChanged null) or input. Each input star is a 48 dp target.
class RatingStars extends StatelessWidget {
  const RatingStars({super.key, required this.value, this.onChanged, this.size = 32, this.label = 'Rating'});

  final double value;
  final ValueChanged<int>? onChanged;
  final double size;
  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    if (onChanged == null) {
      return Semantics(
        label: '$label ${value.toStringAsFixed(1)} of 5',
        excludeSemantics: true,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.star_rounded, size: size, color: c.ink),
            const SizedBox(width: 2),
            Text(
              value.toStringAsFixed(1),
              style: spec(size: size * 0.6).copyWith(color: c.ink),
            ),
          ],
        ),
      );
    }
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var n = 1; n <= 5; n++)
          Semantics(
            label: '$label: $n of 5',
            selected: value.round() == n,
            button: true,
            excludeSemantics: true,
            child: InkResponse(
              onTap: () => onChanged!(n),
              radius: 24,
              child: SizedBox.square(
                dimension: WorklyShape.touch,
                child: Icon(
                  n <= value ? Icons.star_rounded : Icons.star_outline_rounded,
                  size: size,
                  color: n <= value ? c.ink : c.mutedInk,
                ),
              ),
            ),
          ),
      ],
    );
  }
}
