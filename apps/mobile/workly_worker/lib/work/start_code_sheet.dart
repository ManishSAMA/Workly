import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:workly_core/workly_core.dart';

/// Start the job at the door: scan the client's QR (sent at once) or type their 6-digit code.
/// Returns true when the job started.
Future<bool?> showStartCodeSheet(BuildContext context, String assignmentId) => showModalBottomSheet<bool>(
  context: context,
  isScrollControlled: true,
  builder: (_) => _StartCodeSheet(assignmentId: assignmentId),
);

class _StartCodeSheet extends StatefulWidget {
  const _StartCodeSheet({required this.assignmentId});
  final String assignmentId;

  @override
  State<_StartCodeSheet> createState() => _StartCodeSheetState();
}

class _StartCodeSheetState extends State<_StartCodeSheet> {
  final _scanner = MobileScannerController(formats: const [BarcodeFormat.qrCode]);
  final _code = TextEditingController();
  bool _busy = false;
  bool _cameraFailed = false;
  String? _error;

  @override
  void dispose() {
    _scanner.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _submit({String? code, String? qr}) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    if (qr != null) await _scanner.stop(); // one scan per try
    if (!mounted) return;
    try {
      await AppScope.of(context).api.startAssignment(widget.assignmentId, code: code, qrToken: qr);
      if (mounted) Navigator.pop(context, true);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.code == 'INVALID_START_CODE'
            ? 'That code does not match. Ask the client to show the QR or the code again.'
            : e.message;
        _busy = false;
      });
      if (qr != null && !_cameraFailed) await _scanner.start();
    }
  }

  void _onDetect(BarcodeCapture capture) {
    final value = capture.barcodes.map((b) => b.rawValue).whereType<String>().firstOrNull;
    if (value == null || value.isEmpty) return;
    // The client's QR holds the qr_token; a QR with only 6 digits is treated as the code.
    if (RegExp(r'^\d{6}$').hasMatch(value)) {
      _submit(code: value);
    } else {
      _submit(qr: value);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    final t = Theme.of(context).textTheme;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Start the job', style: t.headlineSmall),
            const SizedBox(height: 4),
            Text('Scan the QR on the client\'s phone, or type their 6-digit code.', style: t.bodyMedium),
            const SizedBox(height: 16),
            if (!_cameraFailed)
              Container(
                height: 260,
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(
                  color: Colors.black,
                  borderRadius: BorderRadius.circular(WorklyShape.card),
                  border: Border.all(color: c.ink, width: WorklyShape.border),
                ),
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    MobileScanner(
                      controller: _scanner,
                      onDetect: _onDetect,
                      errorBuilder: (context, error) {
                        WidgetsBinding.instance.addPostFrameCallback((_) {
                          if (mounted) setState(() => _cameraFailed = true);
                        });
                        return const SizedBox.shrink();
                      },
                    ),
                    // Aim box
                    Center(
                      child: Container(
                        width: 180,
                        height: 180,
                        decoration: BoxDecoration(
                          border: Border.all(color: c.marigold, width: 3),
                          borderRadius: BorderRadius.circular(WorklyShape.control),
                        ),
                      ),
                    ),
                    if (_busy)
                      const ColoredBox(
                        color: Color(0x88000000),
                        child: Center(child: CircularProgressIndicator()),
                      ),
                  ],
                ),
              )
            else
              CraftCard(child: Text('The camera is not available. Type the code instead.', style: t.bodyMedium)),
            const SizedBox(height: 16),
            TextField(
              controller: _code,
              keyboardType: TextInputType.number,
              maxLength: 6,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              style: spec(size: 24).copyWith(color: c.ink, letterSpacing: 8),
              textAlign: TextAlign.center,
              onChanged: (_) => setState(() {}),
              onSubmitted: (v) => v.length == 6 ? _submit(code: v) : null,
              decoration: InputDecoration(
                labelText: '6-digit start code',
                errorText: _error,
                errorMaxLines: 3,
                counterText: '', // the error needs the full width
              ),
            ),
            const SizedBox(height: 8),
            PrimaryButton(
              'Start job',
              busy: _busy,
              onPressed: _code.text.length == 6 ? () => _submit(code: _code.text) : null,
            ),
          ],
        ),
      ),
    );
  }
}
