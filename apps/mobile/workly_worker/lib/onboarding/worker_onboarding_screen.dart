import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:latlong2/latlong.dart';
import 'package:workly_core/workly_core.dart';

import '../app.dart';

/// Worker profile: name, trades, skills, experience, wage, base location and radius.
/// First sign-in: it is the gate before the tabs. Later: opened from Profile to edit.
/// Save = PUT /worker/profile, then publish, so the worker can take jobs at once.
class WorkerOnboardingScreen extends StatefulWidget {
  const WorkerOnboardingScreen({super.key, this.initial, this.editing = false});
  final WorkerProfile? initial;
  final bool editing;

  @override
  State<WorkerOnboardingScreen> createState() => _WorkerOnboardingScreenState();
}

class _WorkerOnboardingScreenState extends State<WorkerOnboardingScreen> {
  static const maxOtherTrades = 4;

  late final _name = TextEditingController(text: widget.initial?.displayName ?? '');
  late final _years = TextEditingController(text: '${widget.initial?.primary?.experienceYears ?? ''}');
  late final _wage = TextEditingController(
    text: widget.initial?.primary?.dailyPaise == null ? '' : '${widget.initial!.primary!.dailyPaise! ~/ 100}',
  );

  List<CatalogItem>? _trades;
  List<CatalogItem> _skillOptions = const [];
  String? _primary;
  final _others = <String>{};
  final _skills = <String>{};
  late double _radius = (widget.initial?.radiusKm ?? 10).clamp(1, 30).toDouble();

  LatLng? _point;
  Locality? _locality;
  Timer? _lookup;
  bool _saving = false;
  int _step = 1;
  String? _error;

  @override
  void initState() {
    super.initState();
    final p = widget.initial;
    if (p != null) {
      _primary = p.primary?.code;
      _others.addAll(p.tradeCodes.where((c) => c != _primary));
      _skills.addAll(p.skills);
    }
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void dispose() {
    _lookup?.cancel();
    _name.dispose();
    _years.dispose();
    _wage.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final app = AppScope.of(context);
    if (_name.text.isEmpty) _name.text = app.me.value?.displayName ?? '';
    try {
      final trades = await app.api.trades();
      if (mounted) setState(() => _trades = trades);
      await _loadSkills();
    } catch (e) {
      if (mounted) showError(context, e);
    }
    // Start the map at the phone's location, else at the saved base, else at any locality.
    final p = widget.initial;
    if (p?.lat != null) {
      setState(() => _point = LatLng(p!.lat!, p.lng!));
      _pointChanged(_point!);
    }
    await app.locate();
    if (!mounted) return;
    final start =
        _point ??
        app.here.value ??
        (app.locality.value == null ? null : LatLng(app.locality.value!.lat, app.locality.value!.lng));
    setState(() {
      _point = start;
      _locality ??= app.locality.value;
    });
  }

  Future<void> _loadSkills() async {
    final codes = [?_primary, ..._others];
    try {
      final skills = await AppScope.of(context).api.skills(codes);
      if (!mounted) return;
      setState(() {
        _skillOptions = skills;
        _skills.removeWhere((s) => !skills.any((o) => o.code == s)); // skills must belong to a chosen trade
      });
    } catch (_) {
      // skills are optional
    }
  }

  void _pointChanged(LatLng p) {
    _point = p;
    _lookup?.cancel();
    _lookup = Timer(const Duration(milliseconds: 400), () async {
      try {
        final loc = await AppScope.of(context).api.nearestLocality(p.latitude, p.longitude);
        if (mounted) setState(() => _locality = loc);
      } catch (_) {
        // keep the last label
      }
    });
  }

  String? _validate() {
    final name = _name.text.trim();
    if (name.length < 2) return 'Enter your name (2 to 60 letters).';
    if (_primary == null) return 'Choose your main trade.';
    final years = int.tryParse(_years.text.trim());
    if (years == null || years < 0 || years > 60) return 'Enter your years of experience (0 to 60).';
    if (_point == null || _locality == null) return 'Set your base location on the map.';
    return null;
  }

  Future<void> _save() async {
    final error = _validate();
    setState(() => _error = error);
    if (error != null) return;
    setState(() => _saving = true);
    final app = AppScope.of(context);
    final rupees = int.tryParse(_wage.text.trim());
    try {
      final saved = await app.api.saveAndPublishWorkerProfile(
        displayName: _name.text.trim(),
        localityId: _locality!.id,
        lat: _point!.latitude,
        lng: _point!.longitude,
        radiusKm: _radius,
        primaryTrade: _primary!,
        otherTrades: _others.toList(),
        experienceYears: int.parse(_years.text.trim()),
        dailyPaise: rupees == null || rupees <= 0 ? null : rupees * 100,
        skills: _skills.toList(),
      );
      Partner.profile.value = saved; // the gate moves on to the tabs
      if (mounted && widget.editing) {
        Navigator.of(context).pop();
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Profile saved.')));
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    final trades = _trades;
    Widget chip(
      CatalogItem item, {
      required bool selected,
      required ValueChanged<bool>? onSelected,
      bool single = false,
    }) {
      final label = Text(item.label);
      final style = t.labelMedium?.copyWith(color: selected ? c.onInk : c.ink);
      return single
          ? ChoiceChip(label: label, selected: selected, labelStyle: style, onSelected: onSelected)
          : FilterChip(label: label, selected: selected, labelStyle: style, onSelected: onSelected);
    }

    final mainTrade = <Widget>[
      Text('Main trade', style: t.titleMedium),
      const SizedBox(height: 10),
      if (trades == null)
        const LinearProgressIndicator()
      else
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final tr in trades)
              chip(
                tr,
                single: true,
                selected: _primary == tr.code,
                onSelected: (_) {
                  setState(() {
                    _primary = tr.code;
                    _others.remove(tr.code);
                  });
                  _loadSkills();
                },
              ),
          ],
        ),
    ];
    final moreTrades = <Widget>[
      const SizedBox(height: 20),
      Text('Other trades (optional)', style: t.titleMedium),
      const SizedBox(height: 10),
      if (trades != null)
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final tr in trades.where((x) => x.code != _primary))
              chip(
                tr,
                selected: _others.contains(tr.code),
                onSelected: !_others.contains(tr.code) && _others.length >= maxOtherTrades
                    ? null
                    : (on) {
                        setState(() => on ? _others.add(tr.code) : _others.remove(tr.code));
                        _loadSkills();
                      },
              ),
          ],
        ),
      if (_skillOptions.isNotEmpty) ...[
        const SizedBox(height: 20),
        Text('Skills', style: t.titleMedium),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final s in _skillOptions)
              chip(
                s,
                selected: _skills.contains(s.code),
                onSelected: (on) => setState(() => on ? _skills.add(s.code) : _skills.remove(s.code)),
              ),
          ],
        ),
      ],
    ];
    // Experience as chips on first setup (no typing); the exact number in edit mode.
    final experience = <Widget>[
      if (widget.editing)
        TextField(
          controller: _years,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(2)],
          decoration: const InputDecoration(labelText: 'Years of experience'),
        )
      else ...[
        Text('How long have you done this work?', style: t.titleMedium),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final (label, years) in const [
              ('Under 1 year', 0),
              ('1–3 years', 2),
              ('4–9 years', 6),
              ('10+ years', 10),
            ])
              ChoiceChip(
                label: Text(label),
                selected: _years.text == '$years',
                labelStyle: t.labelMedium?.copyWith(color: _years.text == '$years' ? c.onInk : c.ink),
                onSelected: (_) => setState(() => _years.text = '$years'),
              ),
          ],
        ),
      ],
      const SizedBox(height: 20),
      TextField(
        controller: _wage,
        keyboardType: TextInputType.number,
        inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
        decoration: const InputDecoration(
          labelText: 'Your usual charge per visit (optional)',
          prefixText: '₹ ',
          helperText: 'Clients see it as a guide. You can skip it.',
        ),
      ),
    ];
    final place = <Widget>[
      Text('Where do you start work?', style: t.titleMedium),
      const SizedBox(height: 4),
      Text(
        'We use your location. Move the map if it is not right. Clients never see this point.',
        style: t.bodySmall?.copyWith(color: c.mutedInk),
      ),
      const SizedBox(height: 10),
      if (_point == null)
        const SizedBox(height: 260, child: Center(child: CircularProgressIndicator()))
      else
        OsmMapPicker(initial: _point!, onChanged: _pointChanged, height: 260),
      const SizedBox(height: 8),
      Row(
        children: [
          const Icon(Icons.place, size: 18),
          const SizedBox(width: 6),
          Expanded(child: Text(_locality?.label ?? 'Finding the area…', style: t.labelLarge)),
        ],
      ),
      const SizedBox(height: 20),
      Row(
        children: [
          Expanded(child: Text('How far will you travel?', style: t.titleMedium)),
          SpecTag('${_radius.round()} km'),
        ],
      ),
      Slider(
        value: _radius,
        min: 1,
        max: 30,
        divisions: 29,
        label: '${_radius.round()} km',
        activeColor: c.ink,
        inactiveColor: c.stoneSoft,
        onChanged: (v) => setState(() => _radius = v.roundToDouble()),
      ),
    ];
    final error = <Widget>[
      if (_error != null) ...[const SizedBox(height: 8), Text(_error!, style: t.bodyMedium?.copyWith(color: c.danger))],
    ];

    if (widget.editing) {
      return Scaffold(
        appBar: AppBar(title: const Text('Edit profile')),
        body: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            TextField(
              controller: _name,
              maxLength: 60,
              textCapitalization: TextCapitalization.words,
              decoration: const InputDecoration(labelText: 'Your name'),
            ),
            const SizedBox(height: 8),
            ...mainTrade,
            ...moreTrades,
            const SizedBox(height: 20),
            ...experience,
            const SizedBox(height: 24),
            ...place,
            ...error,
          ],
        ),
        bottomNavigationBar: BottomActionBar(
          child: PrimaryButton('Save profile', busy: _saving, onPressed: _save),
        ),
      );
    }

    // First setup: one decision at a time, to the first "On duty" in about a minute.
    const labels = {1: 'Your trade', 2: 'Your area', 3: 'Your experience'};
    final canNext = switch (_step) {
      1 => _primary != null,
      2 => _point != null && _locality != null,
      _ => _years.text.isNotEmpty,
    };
    return PopScope(
      canPop: _step == 1,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) setState(() => _step--);
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Set up in 1 minute'),
          actions: [TextButton(onPressed: () => AppScope.of(context).api.signOut(), child: const Text('Sign out'))],
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(44),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
              child: StepProgress(step: _step, total: 3, label: labels[_step]!, hint: '${(4 - _step) * 20} sec left'),
            ),
          ),
        ),
        body: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            ...switch (_step) {
              1 => [
                Text('What work do you do?', style: t.headlineSmall),
                const SizedBox(height: 6),
                Text(
                  'Pick one. You can add more trades and skills later in Profile.',
                  style: t.bodyMedium?.copyWith(color: c.mutedInk),
                ),
                const SizedBox(height: 16),
                ...mainTrade,
              ],
              2 => place,
              _ => experience,
            },
            ...error,
          ],
        ),
        bottomNavigationBar: BottomActionBar(
          child: _step < 3
              ? PrimaryButton(
                  'Next',
                  icon: Icons.arrow_forward,
                  onPressed: canNext ? () => setState(() => _step++) : null,
                )
              : PrimaryButton('Finish and start', icon: Icons.check, busy: _saving, onPressed: canNext ? _save : null),
        ),
      ),
    );
  }
}
