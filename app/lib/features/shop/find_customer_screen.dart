import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/qr_scanner.dart';
import 'add_points_screen.dart';
import 'redeem_screen.dart';

enum FindPurpose { earn, redeem }

/// Counter step 1: scan the customer's QR, or type their mobile. New customer → quick add.
class FindCustomerScreen extends StatefulWidget {
  const FindCustomerScreen({super.key, required this.purpose});
  final FindPurpose purpose;
  @override
  State<FindCustomerScreen> createState() => _FindCustomerScreenState();
}

class _FindCustomerScreenState extends State<FindCustomerScreen> {
  final _mobile = TextEditingController();
  bool _resolving = false;
  Map<String, dynamic>? _found;
  bool _notFound = false;

  @override
  void dispose() {
    _mobile.dispose();
    super.dispose();
  }

  Future<void> _resolve(Map<String, String> by) async {
    if (_resolving) return;
    setState(() {
      _resolving = true;
      _notFound = false;
    });
    try {
      final r = await context.read<ApiClient>().spost('customers/resolve', by) as Map<String, dynamic>;
      if (!mounted) return;
      if (r['found'] == true) {
        HapticFeedback.mediumImpact();
        setState(() => _found = r['customer'] as Map<String, dynamic>);
        if (by.containsKey('qr')) _go(); // scanned QR: go straight on
      } else {
        setState(() => _notFound = true);
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _resolving = false);
    }
  }

  void _go() {
    final c = _found!;
    Navigator.pushReplacement(
      context,
      MaterialPageRoute(builder: (_) => widget.purpose == FindPurpose.earn ? AddPointsScreen(customer: c) : RedeemScreen(customer: c)),
    );
  }

  Future<void> _quickAdd() async {
    final res = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => QuickAddSheet(mobile: _mobile.text),
    );
    if (res != null && mounted) {
      await _resolve({'mobile': _mobile.text.isNotEmpty ? _mobile.text : '${res['mobile']}'});
    }
  }

  @override
  Widget build(BuildContext context) {
    final at = _found?['atThisShop'] as Map<String, dynamic>?;
    return Scaffold(
      backgroundColor: Colors.white,
      body: Column(children: [
        SizedBox(
          height: 380,
          child: QrScannerView(
            title: widget.purpose == FindPurpose.earn ? 'Scan customer QR to add points' : 'Scan customer QR to redeem',
            hint: 'Ask the customer to open Mere Points › My QR',
            busy: _resolving,
            onCode: (v) => _resolve({'qr': v}),
          ),
        ),
        Expanded(
          child: ListView(padding: const EdgeInsets.all(16), children: [
            const Text('Or search by mobile number', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Row(children: [
              Expanded(
                child: TextField(
                  controller: _mobile,
                  keyboardType: TextInputType.phone,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
                  style: const TextStyle(fontSize: 20),
                  decoration: const InputDecoration(prefixText: '+91  '),
                  onChanged: (v) {
                    setState(() {
                      _found = null;
                      _notFound = false;
                    });
                    if (v.length == 10) _resolve({'mobile': v});
                  },
                ),
              ),
            ]),
            const SizedBox(height: 12),
            if (_found != null)
              WhiteCard(
                margin: EdgeInsets.zero,
                color: VP.ground,
                onTap: _go,
                child: Row(children: [
                  Initials('${_found!['name']}'),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${_found!['name'] ?? 'Customer'}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
                      Text('${prettyMobile(_found!['mobile'] as String?)} · ${professions[_found!['profession']] ?? ''}${_found!['level'] != null ? ' · ${_found!['level']}' : ''}',
                          style: const TextStyle(color: VP.muted, fontSize: 14)),
                    ]),
                  ),
                  Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text(pts(asNum(at?['balance'])), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: VP.blue)),
                    Text(at?['firstVisit'] == true ? 'first visit' : 'pts here', style: const TextStyle(fontSize: 12, color: VP.muted)),
                  ]),
                ]),
              ),
            if (_notFound) ...[
              const InfoNote('No Mere Points account with this number yet.', icon: Icons.person_search_outlined),
              const SizedBox(height: 12),
            ],
            if (widget.purpose == FindPurpose.earn) ...[
              const SizedBox(height: 16),
              OutlinedButton.icon(onPressed: _quickAdd, icon: const Icon(Icons.person_add_alt), label: const Text('New customer? Add by mobile')),
              const SizedBox(height: 6),
              const Text('They get an SMS with the app link and their points', textAlign: TextAlign.center, style: TextStyle(fontSize: 13, color: VP.muted)),
            ],
          ]),
        ),
      ]),
    );
  }
}

/// Counter quick-add: under 15 seconds, customer doesn't need the app yet.
class QuickAddSheet extends StatefulWidget {
  const QuickAddSheet({super.key, this.mobile = ''});
  final String mobile;
  @override
  State<QuickAddSheet> createState() => _QuickAddSheetState();
}

class _QuickAddSheetState extends State<QuickAddSheet> {
  late final _mobile = TextEditingController(text: widget.mobile);
  final _name = TextEditingController();
  String _profession = 'carpenter';

  @override
  void dispose() {
    _mobile.dispose();
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return SafeArea(
      child: Container(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.of(context).size.height * 0.85,
        ),
        padding: EdgeInsets.fromLTRB(20, 16, 20, bottomInset + 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Expanded(
                  child: Text(
                    'Add new customer',
                    style: TextStyle(fontSize: 21, fontWeight: FontWeight.w800),
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.pop(context),
                  icon: const Icon(Icons.close),
                  tooltip: 'Close',
                ),
              ],
            ),
            const SizedBox(height: 8),
            Flexible(
              child: SingleChildScrollView(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    TextField(
                      controller: _mobile,
                      keyboardType: TextInputType.phone,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
                      decoration: const InputDecoration(labelText: 'Mobile', prefixText: '+91  '),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _name,
                      textCapitalization: TextCapitalization.words,
                      decoration: const InputDecoration(labelText: 'Name'),
                    ),
                    const SizedBox(height: 14),
                    const Text('Profession', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: VP.muted)),
                    const SizedBox(height: 6),
                    ChoiceChips<String>(
                      options: professions,
                      selected: {_profession},
                      onTap: (p) => setState(() => _profession = p),
                    ),
                    const SizedBox(height: 14),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 10),
            BusyButton(
              label: 'Add customer',
              onPressed: () async {
                final r = await context.read<ApiClient>().spost('customers', {
                  'mobile': _mobile.text,
                  'name': _name.text.trim(),
                  'profession': _profession,
                });
                if (context.mounted) Navigator.pop(context, {...(r as Map<String, dynamic>), 'mobile': _mobile.text});
              },
            ),
          ],
        ),
      ),
    );
  }
}
