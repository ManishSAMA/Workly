import 'package:flutter/material.dart';

import 'tokens.dart';

/// Light and dark ThemeData built from the Workshop Craft tokens. Structure is identical in
/// both modes; only the token values change (DESIGN.md "Dark Mode").
abstract final class WorklyTheme {
  static ThemeData light() => _build(WorklyColors.light, Brightness.light);
  static ThemeData dark() => _build(WorklyColors.dark, Brightness.dark);

  static ThemeData _build(WorklyColors c, Brightness b) {
    final scheme = ColorScheme(
      brightness: b,
      primary: c.ink,
      onPrimary: c.onInk,
      secondary: c.marigold,
      onSecondary: c.onMarigold,
      error: c.danger,
      onError: c.onDanger,
      surface: c.surface,
      onSurface: c.ink,
      onSurfaceVariant: c.mutedInk,
      outline: c.border,
      outlineVariant: c.border,
      surfaceContainerLowest: c.surface,
      surfaceContainerLow: c.surface,
      surfaceContainer: c.surface2,
      surfaceContainerHigh: c.surface2,
      surfaceContainerHighest: c.stoneSoft,
    );
    final text = TextTheme(
      displaySmall: archivo(34, FontWeight.w900, height: 0.98, width: 75),
      headlineMedium: archivo(30, FontWeight.w800, height: 1.1),
      headlineSmall: archivo(24, FontWeight.w800, height: 1.1),
      titleLarge: archivo(20, FontWeight.w700),
      titleMedium: archivo(18, FontWeight.w700),
      titleSmall: archivo(15, FontWeight.w700),
      bodyLarge: archivo(16, FontWeight.w400, height: 1.6),
      bodyMedium: archivo(16, FontWeight.w400, height: 1.5),
      bodySmall: archivo(14, FontWeight.w400, height: 1.45),
      labelLarge: archivo(15, FontWeight.w700, height: 1.2),
      labelMedium: archivo(14, FontWeight.w600, height: 1.25),
      labelSmall: archivo(12, FontWeight.w600, height: 1.25),
    ).apply(bodyColor: c.ink, displayColor: c.ink);

    final control = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(WorklyShape.control),
      side: BorderSide(color: c.ink, width: WorklyShape.border),
    );
    OutlineInputBorder field(Color color) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(WorklyShape.control),
      borderSide: BorderSide(color: color, width: WorklyShape.border),
    );

    return ThemeData(
      useMaterial3: true,
      brightness: b,
      colorScheme: scheme,
      scaffoldBackgroundColor: c.page,
      textTheme: text,
      extensions: [c],
      materialTapTargetSize: MaterialTapTargetSize.padded,
      splashFactory: NoSplash.splashFactory,
      appBarTheme: AppBarTheme(
        backgroundColor: c.page,
        foregroundColor: c.ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: archivo(20, FontWeight.w800).copyWith(color: c.ink),
        shape: Border(
          bottom: BorderSide(color: c.border, width: WorklyShape.border),
        ),
      ),
      cardTheme: CardThemeData(
        color: c.surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(WorklyShape.card),
          side: BorderSide(color: c.border, width: WorklyShape.border),
        ),
      ),
      dividerTheme: DividerThemeData(color: c.border, thickness: WorklyShape.border, space: 0),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: c.ink,
          foregroundColor: c.onInk,
          minimumSize: const Size(WorklyShape.touch, WorklyShape.touch),
          padding: const EdgeInsets.symmetric(horizontal: 20),
          textStyle: text.labelLarge,
          shape: control,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          backgroundColor: c.surface,
          foregroundColor: c.ink,
          minimumSize: const Size(WorklyShape.touch, WorklyShape.touch),
          padding: const EdgeInsets.symmetric(horizontal: 20),
          textStyle: text.labelLarge,
          side: BorderSide(color: c.ink, width: WorklyShape.border),
          shape: control,
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: c.ink,
          minimumSize: const Size(WorklyShape.touch, WorklyShape.touch),
          textStyle: text.labelLarge?.copyWith(decoration: TextDecoration.underline, decorationThickness: 2),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: c.surface,
        constraints: const BoxConstraints(minHeight: WorklyShape.touch),
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        labelStyle: text.labelMedium?.copyWith(color: c.mutedInk),
        floatingLabelStyle: text.labelMedium?.copyWith(color: c.ink),
        hintStyle: text.bodyMedium?.copyWith(color: c.mutedInk),
        helperStyle: text.bodySmall?.copyWith(color: c.mutedInk),
        errorStyle: text.bodySmall?.copyWith(color: c.danger),
        border: field(c.border),
        enabledBorder: field(c.border),
        focusedBorder: field(c.ink),
        errorBorder: field(c.danger),
        focusedErrorBorder: field(c.danger),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: c.surface,
        selectedColor: c.ink,
        disabledColor: c.surface2,
        labelStyle: text.labelMedium?.copyWith(color: c.ink),
        secondaryLabelStyle: text.labelMedium?.copyWith(color: c.onInk),
        checkmarkColor: c.onInk,
        side: BorderSide(color: c.ink, width: WorklyShape.border),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(WorklyShape.control)),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
        showCheckmark: true,
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: c.surface,
        indicatorColor: c.ink,
        elevation: 0,
        height: 68,
        indicatorShape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(WorklyShape.control)),
        iconTheme: WidgetStateProperty.resolveWith(
          (s) => IconThemeData(color: s.contains(WidgetState.selected) ? c.onInk : c.mutedInk),
        ),
        labelTextStyle: WidgetStateProperty.resolveWith(
          (s) => text.labelSmall?.copyWith(color: s.contains(WidgetState.selected) ? c.ink : c.mutedInk),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: c.ink,
        contentTextStyle: text.bodyMedium?.copyWith(color: c.onInk),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(WorklyShape.control)),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: c.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(WorklyShape.card),
          side: BorderSide(color: c.ink, width: WorklyShape.border),
        ),
        titleTextStyle: text.titleLarge,
        contentTextStyle: text.bodyMedium,
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: c.surface,
        showDragHandle: true,
        dragHandleColor: c.border,
        shape: RoundedRectangleBorder(
          borderRadius: const BorderRadius.vertical(top: Radius.circular(WorklyShape.card)),
          side: BorderSide(color: c.ink, width: WorklyShape.border),
        ),
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(color: c.ink, linearTrackColor: c.stoneSoft),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? c.onInk : c.mutedInk),
        trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? c.green : c.surface2),
      ),
      checkboxTheme: CheckboxThemeData(
        fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? c.ink : c.surface),
        checkColor: WidgetStatePropertyAll(c.onInk),
        side: BorderSide(color: c.ink, width: WorklyShape.border),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(WorklyShape.tag)),
      ),
    );
  }
}
