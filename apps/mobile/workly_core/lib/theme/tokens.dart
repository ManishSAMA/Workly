import 'package:flutter/material.dart';

/// Workshop Craft tokens, copied from apps/web/DESIGN.md (the single source of truth).
/// Brand = ink. Marigold only for instant/urgent work. Green only for available/verified.
@immutable
class WorklyColors extends ThemeExtension<WorklyColors> {
  const WorklyColors({
    required this.page,
    required this.surface,
    required this.surface2,
    required this.border,
    required this.ink,
    required this.mutedInk,
    required this.onInk,
    required this.stoneSoft,
    required this.marigold,
    required this.onMarigold,
    required this.marigoldSoft,
    required this.marigoldSoftFg,
    required this.green,
    required this.terracotta,
    required this.danger,
    required this.onDanger,
  });

  final Color page, surface, surface2, border, ink, mutedInk, onInk, stoneSoft;
  final Color marigold, onMarigold, marigoldSoft, marigoldSoftFg;
  final Color green, terracotta, danger, onDanger;

  static const light = WorklyColors(
    page: Color(0xFFF1EDE4),
    surface: Color(0xFFFBF9F4),
    surface2: Color(0xFFE9E4D8),
    border: Color(0xFFCFC8B9),
    ink: Color(0xFF151412),
    mutedInk: Color(0xFF5E5A52),
    onInk: Color(0xFFFBF9F4),
    stoneSoft: Color(0xFFE2DCCE),
    marigold: Color(0xFFFFB000),
    onMarigold: Color(0xFF151412),
    marigoldSoft: Color(0xFFFFECBF),
    marigoldSoftFg: Color(0xFF151412),
    green: Color(0xFF1E7B4A),
    terracotta: Color(0xFFB04A26),
    danger: Color(0xFFB3261E),
    onDanger: Color(0xFFFFFFFF),
  );

  static const dark = WorklyColors(
    page: Color(0xFF111214),
    surface: Color(0xFF1A1B1E),
    surface2: Color(0xFF242529),
    border: Color(0xFF3E3E42),
    ink: Color(0xFFEDEAE3),
    mutedInk: Color(0xFFA6A197),
    onInk: Color(0xFF111214),
    stoneSoft: Color(0xFF303034),
    marigold: Color(0xFFFFB81C),
    onMarigold: Color(0xFF151412),
    marigoldSoft: Color(0xFF3A2D0C),
    marigoldSoftFg: Color(0xFFFFCD66),
    green: Color(0xFF5CC28B),
    terracotta: Color(0xFFF07A55),
    danger: Color(0xFFF87171),
    onDanger: Color(0xFF280A0A),
  );

  @override
  WorklyColors copyWith() => this;

  @override
  WorklyColors lerp(WorklyColors? other, double t) => t < 0.5 || other == null ? this : other;
}

/// Geometry from DESIGN.md: tight corners, 1.5 px rules, hard ink shadows, 48 px touch.
abstract final class WorklyShape {
  static const double tag = 4, control = 8, card = 10;
  static const double border = 1.5, instantBorder = 2;
  static const double touch = 48;
  static const Offset shadow = Offset(3, 3), shadowLg = Offset(6, 6);
}

/// Archivo is a variable font (wght + wdth): set the axes explicitly so every weight renders.
TextStyle archivo(double size, FontWeight weight, {double height = 1.35, double width = 100}) => TextStyle(
  fontFamily: 'Archivo',
  package: 'workly_core',
  fontSize: size,
  fontWeight: weight,
  height: height,
  fontVariations: [FontVariation.weight(weight.value.toDouble()), FontVariation.width(width)],
);

/// Spec tags: mono, small, uppercase, tabular. Prices, distance, time, status.
TextStyle spec({double size = 11, FontWeight weight = FontWeight.w700}) => TextStyle(
  fontFamily: 'JetBrainsMono',
  package: 'workly_core',
  fontSize: size,
  fontWeight: weight,
  letterSpacing: size * 0.04,
  height: 1.25,
  fontVariations: [FontVariation.weight(weight.value.toDouble())],
  fontFeatures: const [FontFeature.tabularFigures()],
);

extension WorklyContext on BuildContext {
  WorklyColors get wc => Theme.of(this).extension<WorklyColors>()!;
}
