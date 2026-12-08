import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';

/// Status words shown to the shop for a bill return.
const returnStatusText = {
  'pending': 'Waiting for customer',
  'disputed': 'Customer disputes',
  'escalated': 'With Mere Points support',
  'applied': 'Done',
  'withdrawn': 'Withdrawn',
  'rejected': 'Cancelled by support',
};

Color returnStatusColor(String? s) => switch (s) {
      'pending' => VP.amberText,
      'disputed' || 'escalated' => VP.red,
      'applied' => VP.green,
      _ => VP.muted,
    };

/// Small "Return · status" pill for a bill row.
class ReturnTag extends StatelessWidget {
  const ReturnTag({super.key, required this.status});
  final String status;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(color: status == 'applied' ? VP.greenSoft : status == 'pending' ? VP.amberSoft : VP.redSoft, borderRadius: BorderRadius.circular(10)),
        child: Text('Return · ${returnStatusText[status] ?? status}', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: returnStatusColor(status))),
      );
}

/// Whether this login may raise returns at the active shop (owner, or staff with the permission).
Future<bool> canRaiseReturns(BuildContext context) async {
  try {
    final p = await context.read<ApiClient>().sget('') as Map<String, dynamic>;
    return (p['me'] as Map<String, dynamic>?)?['canReturn'] == true;
  } catch (_) {
    return false;
  }
}

/// Bill details from the entries list, with the Return button.
Future<bool?> showBillSheet(BuildContext context, Map<String, dynamic> e, {bool? canReturn}) async {
  final allowed = canReturn ?? await canRaiseReturns(context);
  if (!context.mounted) return null;
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
    builder: (ctx) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Bill ${rupees(asNum(e['bill_rupees']))}', style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          Text([
            '${e['customer_name']}',
            shortDate(e['created_at']),
            if (e['invoice_no'] != null) 'Invoice ${e['invoice_no']}',
            '${pts(asNum(e['points']))} points',
          ].join(' · '), style: const TextStyle(color: VP.muted)),
          if (asNum(e['returned_rupees']) > 0) ...[
            const SizedBox(height: 8),
            InfoNote('${rupees(asNum(e['returned_rupees']))} of this bill already returned.', icon: Icons.undo),
          ],
          if (e['locked_until'] != null) ...[
            const SizedBox(height: 8),
            InfoNote('Points locked until ${shortDate(e['locked_until'])}. The customer can redeem them after that.', icon: Icons.lock_clock),
          ],
          if (e['return_status'] != null) ...[
            const SizedBox(height: 10),
            Align(alignment: Alignment.centerLeft, child: ReturnTag(status: '${e['return_status']}')),
          ],
          const SizedBox(height: 16),
          if (e['returnable'] == true && allowed)
            FilledButton.icon(
              style: FilledButton.styleFrom(backgroundColor: VP.red, minimumSize: const Size.fromHeight(52)),
              onPressed: () async {
                final done = await showRaiseReturnSheet(ctx, e);
                if (done == true && ctx.mounted) Navigator.pop(ctx, true);
              },
              icon: const Icon(Icons.undo),
              label: const Text('Return'),
            )
          else if (e['returnable'] == true && !allowed)
            const InfoNote('Ask the owner to give you the "Can raise returns" permission.', icon: Icons.lock_outline),
          if (['pending', 'disputed', 'escalated'].contains(e['return_status']))
            OutlinedButton(
              onPressed: () => Navigator.push(ctx, MaterialPageRoute(builder: (_) => const ReturnsScreen())),
              child: const Text('See open returns'),
            ),
        ]),
      ),
    ),
  );
}

/// Shop enters the returned amount; we show how many points come back before saving.
Future<bool?> showRaiseReturnSheet(BuildContext context, Map<String, dynamic> e, {Map<String, dynamic>? editing}) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
    builder: (_) => _RaiseReturn(entryId: '${e['public_id'] ?? (e['bill'] as Map?)?['entryId']}', billRupees: asNum(e['bill_rupees'] ?? (e['bill'] as Map?)?['amountRupees']), editing: editing),
  );
}

class _RaiseReturn extends StatefulWidget {
  const _RaiseReturn({required this.entryId, required this.billRupees, this.editing});
  final String entryId;
  final num billRupees;
  final Map<String, dynamic>? editing;
  @override
  State<_RaiseReturn> createState() => _RaiseReturnState();
}

class _RaiseReturnState extends State<_RaiseReturn> {
  late final _amount = TextEditingController(text: widget.editing != null ? '${widget.editing!['returnRupees']}' : '');
  final _note = TextEditingController();
  Map<String, dynamic>? _preview;
  Object? _previewError;
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    if (_amount.text.isNotEmpty) _quote();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  void _changed(String _) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), _quote);
  }

  Future<void> _quote() async {
    final a = num.tryParse(_amount.text);
    if (a == null || a <= 0) {
      setState(() => _preview = null);
      return;
    }
    // While editing, the open return's own amount is not counted as "already returned".
    try {
      final r = await context.read<ApiClient>().sget('points/${widget.entryId}/return-preview', query: {'amountRupees': a}) as Map<String, dynamic>;
      if (mounted) {
        setState(() {
          _preview = r;
          _previewError = null;
        });
      }
    } catch (err) {
      if (mounted) {
        setState(() {
          _preview = null;
          _previewError = err;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = _preview;
    final editing = widget.editing != null;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, MediaQuery.of(context).viewInsets.bottom + 20),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(editing ? 'Change return amount' : 'Return on bill ${rupees(widget.billRupees)}', style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800)),
        const SizedBox(height: 4),
        const Text('Enter the total amount of goods that came back on this bill.', style: TextStyle(color: VP.muted)),
        const SizedBox(height: 14),
        TextField(
          controller: _amount,
          autofocus: true,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]'))],
          decoration: const InputDecoration(labelText: 'Return amount', prefixText: '₹ '),
          onChanged: _changed,
        ),
        const SizedBox(height: 10),
        if (!editing) TextField(controller: _note, maxLength: 200, decoration: const InputDecoration(labelText: 'What came back (optional)')),
        if (p != null)
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: VP.amberSoft, borderRadius: BorderRadius.circular(14)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${pts(asNum(p['pointsBack']))} points will be taken back', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: VP.amberText)),
              const SizedBox(height: 4),
              Text(
                p['fullReturn'] == true
                    ? 'Whole bill returned.'
                    : 'Bill becomes ${rupees(asNum(p['billLeftRupees']))} and earns ${pts(asNum(p['billPointsAfter']))} points under the same rules it was given with.',
                style: const TextStyle(color: Color(0xFF5C3A00)),
              ),
              const SizedBox(height: 4),
              Text('The points go on hold now. The customer can accept or dispute; with no reply it is done in ${p['autoConfirmHours']} hours.',
                  style: const TextStyle(fontSize: 13, color: Color(0xFF5C3A00))),
            ]),
          ),
        if (_previewError != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('$_previewError', style: const TextStyle(color: VP.red))),
        const SizedBox(height: 16),
        BusyButton(
          label: editing ? 'Save new amount' : 'Raise return',
          color: VP.red,
          onPressed: () async {
            final a = num.tryParse(_amount.text);
            if (a == null || a <= 0) throw ApiException(400, 'AMOUNT', 'Enter the return amount');
            final api = context.read<ApiClient>();
            final note = _note.text.trim();
            if (editing) {
              await api.spost('returns/${widget.editing!['id']}/edit', {'amountRupees': a});
            } else {
              await api.spost('points/${widget.entryId}/return', {'amountRupees': a, if (note.isNotEmpty) 'note': note});
            }
            if (!context.mounted) return;
            final messenger = ScaffoldMessenger.of(context);
            Navigator.pop(context, true);
            messenger.showSnackBar(SnackBar(content: Text(editing ? 'Return changed. The customer is told.' : 'Return raised. The customer is told.'), backgroundColor: VP.green));
          },
        ),
      ]),
    );
  }
}

/// Open returns (and recent ones) for the shop: withdraw, change the amount, call the customer.
class ReturnsScreen extends StatefulWidget {
  const ReturnsScreen({super.key});
  @override
  State<ReturnsScreen> createState() => _ReturnsScreenState();
}

class _ReturnsScreenState extends State<ReturnsScreen> {
  String _status = 'open';
  final _key = GlobalKey<AsyncViewState<List<dynamic>>>();

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return Scaffold(
      appBar: AppBar(title: const Text('Returns')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: ChoiceChips<String>(options: const {'open': 'Open', 'all': 'All'}, selected: {_status}, onTap: (s) {
            setState(() => _status = s);
            _key.currentState?.reload();
          }),
        ),
        Expanded(
          child: AsyncView<List<dynamic>>(
            key: _key,
            load: () async => await api.sget('returns', query: {'status': _status}) as List<dynamic>,
            builder: (context, list, reload) {
              if (list.isEmpty) return const Center(child: Text('No returns', style: TextStyle(color: VP.muted)));
              return ListView(padding: const EdgeInsets.only(bottom: 40), children: [
                for (final r in list.cast<Map<String, dynamic>>()) _ReturnCard(r: r, reload: reload),
              ]);
            },
          ),
        ),
      ]),
    );
  }
}

class _ReturnCard extends StatelessWidget {
  const _ReturnCard({required this.r, required this.reload});
  final Map<String, dynamic> r;
  final Future<void> Function() reload;

  @override
  Widget build(BuildContext context) {
    final bill = r['bill'] as Map<String, dynamic>;
    final cust = r['customer'] as Map<String, dynamic>;
    final status = '${r['status']}';
    final open = r['open'] == true;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: WhiteCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text('${cust['name'] ?? prettyMobile(cust['mobile'] as String?)}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
            ReturnTag(status: status),
          ]),
          const SizedBox(height: 4),
          Text('Return ${rupees(asNum(r['returnRupees']))} of bill ${rupees(asNum(bill['amountRupees']))}${bill['invoiceNo'] != null ? ' (${bill['invoiceNo']})' : ''} · ${pts(asNum(r['points']))} points',
              style: const TextStyle(color: Color(0xFF3C4856))),
          Text('${shortDate(r['createdAt'])}${r['createdBy'] != null ? ' · by ${r['createdBy']}' : ''} · ${r['id']}', style: const TextStyle(fontSize: 12, color: VP.muted)),
          if (r['note'] != null) Text('Note: ${r['note']}', style: const TextStyle(fontSize: 13)),
          if (r['disputeNote'] != null) ...[
            const SizedBox(height: 6),
            InfoNote('Customer says: ${r['disputeNote']}', icon: Icons.report_outlined, color: VP.red, bg: VP.redSoft),
          ],
          if (status == 'pending' && r['autoApplyAt'] != null) Text('Done by itself on ${shortDate(r['autoApplyAt'])} if the customer does nothing', style: const TextStyle(fontSize: 12, color: VP.muted)),
          if (status == 'disputed' && r['escalateAt'] != null) Text('Sort it out with the customer before ${shortDate(r['escalateAt'])}, else it goes to Mere Points support', style: const TextStyle(fontSize: 12, color: VP.red)),
          if (asNum(r['owedPoints']) > 0) Text('${pts(asNum(r['owedPoints']))} points were already used: they come from the customer\'s next points here', style: const TextStyle(fontSize: 12, color: VP.muted)),
          if (r['resolutionNote'] != null) Text('Support: ${r['resolutionNote']}', style: const TextStyle(fontSize: 12, color: VP.muted)),
          if (open) ...[
            const SizedBox(height: 8),
            Wrap(spacing: 8, runSpacing: 4, children: [
              OutlinedButton.icon(onPressed: () => launchUrl(Uri.parse('tel:+${cust['mobile']}')), icon: const Icon(Icons.call, size: 18), label: const Text('Call')),
              if (status != 'escalated')
                OutlinedButton(
                  onPressed: () async {
                    final ok = await showRaiseReturnSheet(context, {'public_id': bill['entryId'], 'bill_rupees': bill['amountRupees']}, editing: r);
                    if (ok == true) await reload();
                  },
                  child: const Text('Change amount'),
                ),
              TextButton(
                style: TextButton.styleFrom(foregroundColor: VP.red),
                onPressed: () async {
                  final yes = await showDialog<bool>(
                    context: context,
                    builder: (_) => AlertDialog(
                      title: const Text('Withdraw this return?'),
                      content: const Text('The points on hold go back to the customer.'),
                      actions: [
                        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('No')),
                        FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Withdraw')),
                      ],
                    ),
                  );
                  if (yes != true || !context.mounted) return;
                  try {
                    await context.read<ApiClient>().spost('returns/${r['id']}/withdraw', {});
                    await reload();
                  } catch (e) {
                    if (context.mounted) showError(context, e);
                  }
                },
                child: const Text('Withdraw'),
              ),
            ]),
          ],
        ]),
      ),
    );
  }
}
