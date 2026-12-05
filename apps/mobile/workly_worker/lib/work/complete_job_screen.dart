import 'dart:io';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:workly_core/workly_core.dart';

/// Finish the job in 3 steps, the easy path first: 1. the camera opens at once for the after
/// photo, 2. a short note (chips or text), 3. "I have received the payment".
/// Pops true when sent (the job is then COMPLETION_PENDING).
class CompleteJobScreen extends StatefulWidget {
  const CompleteJobScreen({super.key, required this.a});
  final Assignment a;

  @override
  State<CompleteJobScreen> createState() => _CompleteJobScreenState();
}

class _CompleteJobScreenState extends State<CompleteJobScreen> {
  int _step = 1;
  final _note = TextEditingController();
  String? _photoPath;
  String? _photoId;
  bool _uploading = false;
  bool _paid = false;
  bool _sending = false;

  static const quickNotes = ['Fixed the problem', 'Replaced a part', 'Cleaned up after work', 'Tested, all working'];

  @override
  void initState() {
    super.initState();
    // Step 1 is the camera itself: open it straight away.
    WidgetsBinding.instance.addPostFrameCallback((_) => _takePhoto(ImageSource.camera));
  }

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _takePhoto(ImageSource source) async {
    final api = AppScope.of(context).api;
    final file = await ImagePicker().pickImage(source: source, maxWidth: 1600, imageQuality: 70);
    if (file == null || !mounted) return;
    setState(() {
      _uploading = true;
      _photoPath = file.path;
      _photoId = null;
    });
    try {
      final (id, _) = await api.uploadPhoto(file.path);
      if (!mounted) return;
      setState(() {
        _photoId = id;
        _step = 2; // photo done: on to the note
      });
    } catch (e) {
      if (mounted) {
        setState(() => _photoPath = null);
        showError(context, e);
      }
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  void _addQuick(String text) {
    final now = _note.text.trim();
    _note.text = now.isEmpty ? '$text.' : '$now $text.';
    setState(() {});
  }

  Future<void> _send() async {
    setState(() => _sending = true);
    try {
      await AppScope.of(context).api.submitCompletion(widget.a.id, afterPhotoId: _photoId!, note: _note.text.trim());
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    const labels = {1: 'After photo', 2: 'What you did', 3: 'Payment'};
    return PopScope(
      canPop: _step == 1,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) setState(() => _step--);
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Finish the job'),
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(44),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
              child: StepProgress(step: _step, total: 3, label: labels[_step]!),
            ),
          ),
        ),
        body: ListView(
          padding: const EdgeInsets.all(20),
          children: switch (_step) {
            1 => _photoStep(context),
            2 => _noteStep(context),
            _ => _paymentStep(context),
          },
        ),
        bottomNavigationBar: BottomActionBar(
          child: switch (_step) {
            1 => PrimaryButton(
              _photoPath == null ? 'Open camera' : 'Next',
              icon: _photoPath == null ? Icons.photo_camera : Icons.arrow_forward,
              busy: _uploading,
              onPressed: _photoId != null
                  ? () => setState(() => _step = 2)
                  : _uploading
                  ? null
                  : () => _takePhoto(ImageSource.camera),
            ),
            2 => PrimaryButton(
              'Next',
              icon: Icons.arrow_forward,
              onPressed: _note.text.trim().isEmpty ? null : () => setState(() => _step = 3),
            ),
            _ => PrimaryButton(
              'Send for verification',
              icon: Icons.send,
              busy: _sending,
              onPressed: _paid && _photoId != null && _note.text.trim().isNotEmpty ? _send : null,
            ),
          },
        ),
      ),
    );
  }

  List<Widget> _photoStep(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return [
      Text('Show the finished work', style: t.headlineSmall),
      const SizedBox(height: 4),
      Text('The client sees this photo before they confirm.', style: t.bodyMedium?.copyWith(color: c.mutedInk)),
      const SizedBox(height: 16),
      if (_photoPath != null)
        ClipRRect(
          borderRadius: BorderRadius.circular(WorklyShape.card),
          child: AspectRatio(
            aspectRatio: 4 / 3,
            child: Stack(
              fit: StackFit.expand,
              children: [
                Image.file(File(_photoPath!), fit: BoxFit.cover, cacheWidth: 900),
                if (_uploading)
                  const ColoredBox(
                    color: Color(0x66000000),
                    child: Center(child: CircularProgressIndicator()),
                  ),
              ],
            ),
          ),
        )
      else
        CraftCard(
          child: Column(
            children: [
              Icon(Icons.photo_camera_outlined, size: 48, color: c.mutedInk),
              const SizedBox(height: 8),
              Text('Take a photo of the finished work.', style: t.bodyLarge, textAlign: TextAlign.center),
            ],
          ),
        ),
      const SizedBox(height: 12),
      Center(
        child: TextButton.icon(
          onPressed: _uploading ? null : () => _takePhoto(ImageSource.gallery),
          icon: const Icon(Icons.photo_library_outlined),
          label: const Text('Choose from gallery'),
        ),
      ),
    ];
  }

  List<Widget> _noteStep(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return [
      Text('What did you do?', style: t.headlineSmall),
      const SizedBox(height: 12),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [for (final q in quickNotes) ActionChip(label: Text(q), onPressed: () => _addQuick(q))],
      ),
      const SizedBox(height: 16),
      TextField(
        controller: _note,
        maxLength: 500,
        minLines: 3,
        maxLines: 6,
        textCapitalization: TextCapitalization.sentences,
        onChanged: (_) => setState(() {}),
        decoration: const InputDecoration(
          labelText: 'Work summary',
          hintText: 'Replaced the tap washer and tightened the valve.',
        ),
      ),
      Text('Tap the chips or type. The client reads this.', style: t.bodySmall?.copyWith(color: c.mutedInk)),
    ];
  }

  List<Widget> _paymentStep(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return [
      Text('Did the client pay you?', style: t.headlineSmall),
      const SizedBox(height: 4),
      Text(
        '${rupees(widget.a.payPaise)}${perUnit(widget.a.payUnit)}, in cash or UPI. Workly does not take payments.',
        style: t.bodyMedium?.copyWith(color: c.mutedInk),
      ),
      const SizedBox(height: 16),
      CraftCard(
        padding: EdgeInsets.zero,
        color: c.marigoldSoft,
        child: SwitchListTile(
          value: _paid,
          onChanged: (v) => setState(() => _paid = v),
          title: Text(
            'I have received the offline payment from the client',
            style: t.bodyLarge?.copyWith(color: c.marigoldSoftFg),
          ),
        ),
      ),
      const SizedBox(height: 12),
      if (!_paid)
        Text(
          'Ask the client to pay first. You can send this only after the payment.',
          style: t.bodySmall?.copyWith(color: c.mutedInk),
        ),
    ];
  }
}
