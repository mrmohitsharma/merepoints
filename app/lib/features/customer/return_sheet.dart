import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';

/// What each return status means to the customer.
const _statusText = {
  'pending': 'Waiting for you',
  'disputed': 'You disputed · shop to sort it out',
  'escalated': 'With Mere Points support',
  'applied': 'Done',
  'withdrawn': 'Withdrawn by shop',
  'rejected': 'Cancelled by support',
};

/// The "Return" tag on a bill in history.
class CustomerReturnTag extends StatelessWidget {
  const CustomerReturnTag({super.key, required this.status});
  final String status;
  @override
  Widget build(BuildContext context) {
    final open = ['pending', 'disputed', 'escalated'].contains(status);
    return Container(
      margin: const EdgeInsets.only(top: 3),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(color: open ? VP.amberSoft : VP.ground, borderRadius: BorderRadius.circular(10)),
      child: Text('Return · ${_statusText[status] ?? status}', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: open ? VP.amberText : VP.muted)),
    );
  }
}

/// Banner on home / shop card for each open return. Tap opens the sheet.
class ReturnBanner extends StatelessWidget {
  const ReturnBanner({super.key, required this.r, required this.onChanged});
  final Map<String, dynamic> r;
  final VoidCallback onChanged;
  @override
  Widget build(BuildContext context) {
    final shop = r['shop'] as Map<String, dynamic>;
    final status = '${r['status']}';
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: WhiteCard(
        color: VP.amberSoft,
        onTap: () => showReturnSheet(context, r).then((_) => onChanged()),
        child: Row(children: [
          const Icon(Icons.undo, color: VP.amberText),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Return at ${shop['name']}: ${pts(asNum(r['points']))} points on hold', style: const TextStyle(fontWeight: FontWeight.w700, color: Color(0xFF5C3A00))),
              Text(status == 'pending' && r['autoApplyAt'] != null ? 'Accept or dispute before ${shortDate(r['autoApplyAt'])}' : _statusText[status] ?? status,
                  style: const TextStyle(fontSize: 13, color: VP.amberText)),
            ]),
          ),
          const Icon(Icons.chevron_right, color: VP.amberText),
        ]),
      ),
    );
  }
}

/// Return details with Accept / Dispute / Call shop (and Escalate once the shop's time is up).
Future<void> showReturnSheet(BuildContext context, Map<String, dynamic> r) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
    builder: (_) => _ReturnSheet(r: r),
  );
}

class _ReturnSheet extends StatelessWidget {
  const _ReturnSheet({required this.r});
  final Map<String, dynamic> r;

  Future<void> _act(BuildContext context, String path, String done, [Map<String, dynamic>? body]) async {
    await context.read<ApiClient>().post('me/returns/${r['id']}/$path', body ?? {});
    if (!context.mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    Navigator.pop(context);
    messenger.showSnackBar(SnackBar(content: Text(done), backgroundColor: VP.green));
  }

  Future<void> _dispute(BuildContext context) async {
    final note = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Dispute this return'),
        content: TextField(controller: note, maxLength: 200, maxLines: 3, decoration: const InputDecoration(hintText: 'What is wrong? e.g. I returned only 2 sheets')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: VP.red), onPressed: () => Navigator.pop(ctx, true), child: const Text('Dispute')),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    final text = note.text.trim();
    await _act(context, 'dispute', 'The shop is told. Your points stay on hold until it is sorted out.', {if (text.isNotEmpty) 'note': text});
  }

  @override
  Widget build(BuildContext context) {
    final shop = r['shop'] as Map<String, dynamic>;
    final bill = r['bill'] as Map<String, dynamic>;
    final status = '${r['status']}';
    final open = r['open'] == true;
    final phone = shop['phone'] as String?;
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Center(child: Container(width: 44, height: 5, decoration: BoxDecoration(color: const Color(0xFFCBD3DC), borderRadius: BorderRadius.circular(3)))),
          const SizedBox(height: 14),
          Row(children: [
            ShopLogo(name: '${shop['name']}', size: 48),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${shop['name']}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
                Text(_statusText[status] ?? status, style: const TextStyle(color: VP.muted)),
              ]),
            ),
          ]),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: VP.amberSoft, borderRadius: BorderRadius.circular(18)),
            child: Column(children: [
              const Text('The shop says goods came back', style: TextStyle(fontSize: 15, color: Color(0xFF5C3A00), fontWeight: FontWeight.w600)),
              Text(rupees(asNum(r['returnRupees'])), style: const TextStyle(fontSize: 40, fontWeight: FontWeight.w800)),
              Text('on your bill of ${rupees(asNum(bill['amountRupees']))} (${shortDate(bill['at'])}${bill['invoiceNo'] != null ? ', ${bill['invoiceNo']}' : ''})',
                  textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF3C4856))),
              const SizedBox(height: 8),
              Text('${pts(asNum(r['points']))} points will be taken back', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: VP.red)),
            ]),
          ),
          if (r['note'] != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text('Shop note: ${r['note']}', style: const TextStyle(color: Color(0xFF3C4856)))),
          if (status == 'pending' && r['autoApplyAt'] != null)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: InfoNote('If you do nothing, this return is done by itself on ${shortDate(r['autoApplyAt'])}.', icon: Icons.schedule),
            ),
          if (status == 'disputed' && r['escalateAt'] != null)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: InfoNote('The shop has until ${shortDate(r['escalateAt'])} to sort this out with you. After that you can send it to Mere Points support.', icon: Icons.schedule),
            ),
          if (r['resolutionNote'] != null) Padding(padding: const EdgeInsets.only(top: 8), child: InfoNote('Support: ${r['resolutionNote']}')),
          if (asNum(r['owedPoints']) > 0)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: InfoNote('${pts(asNum(r['owedPoints']))} of these points were already used, so they will come from your next points at this shop.'),
            ),
          const SizedBox(height: 16),
          if (open) ...[
            BusyButton(label: 'Accept return', icon: Icons.check, color: VP.green, onPressed: () => _act(context, 'accept', 'Return accepted.')),
            const SizedBox(height: 10),
            if (status == 'pending')
              OutlinedButton(
                style: OutlinedButton.styleFrom(foregroundColor: VP.red, side: const BorderSide(color: VP.red, width: 2)),
                onPressed: () async {
                  try {
                    await _dispute(context);
                  } catch (e) {
                    if (context.mounted) showError(context, e);
                  }
                },
                child: const Text('Dispute'),
              ),
            if (status == 'disputed' && r['canEscalate'] == true)
              BusyButton(label: 'Send to Mere Points support', outlined: true, onPressed: () => _act(context, 'escalate', 'Sent to Mere Points support. They will look into it.')),
            const SizedBox(height: 10),
          ],
          if (phone != null && phone.isNotEmpty)
            TextButton.icon(
              onPressed: () => launchUrl(Uri.parse('tel:${phone.length == 12 && phone.startsWith('91') ? '+$phone' : phone}')),
              icon: const Icon(Icons.call),
              label: const Text('Call shop'),
            ),
        ]),
      ),
    );
  }
}
