import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../auth/language_screen.dart';
import 'pro_profile_screen.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});
  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {

  Future<void> _edit(String field, String label, {String? initial, String? hint}) async {
    final c = TextEditingController(text: initial ?? '');
    final v = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(label),
        content: TextField(controller: c, autofocus: true, decoration: InputDecoration(hintText: hint)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: () => Navigator.pop(ctx, c.text.trim()), child: const Text('Save')),
        ],
      ),
    );
    if (v == null || v.isEmpty || !mounted) return;
    try {
      await context.read<ApiClient>().patch('me/customer', {field: v});
      if (mounted) await context.read<Session>().refresh();
      if (mounted) showOk(context, 'Saved');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = context.watch<Session>();
    Widget row(IconData icon, String title, String sub, VoidCallback onTap, {Color? subColor}) => ListTile(
          leading: Icon(icon, color: VP.blue),
          title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
          subtitle: Text(sub, style: TextStyle(color: subColor ?? VP.muted)),
          trailing: const Icon(Icons.chevron_right),
          onTap: onTap,
        );
    return Scaffold(
      appBar: AppBar(title: Text(context.t('profile'))),
      body: ListView(padding: const EdgeInsets.only(bottom: 100), children: [
        Container(
          color: Colors.white,
          padding: const EdgeInsets.all(16),
          child: Row(children: [
            Initials(s.name, size: 62),
            const SizedBox(width: 14),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(s.name ?? '', style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w700)),
                Text('+91 ${prettyMobile(s.mobile)}', style: const TextStyle(color: VP.muted)),
              ]),
            ),
            TextButton(onPressed: () => _edit('city', 'City'), child: const Text('Edit city')),
          ]),
        ),
        const SizedBox(height: 12),
        WhiteCard(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Column(children: [
            row(
              Icons.account_balance_outlined,
              'UPI ID for payouts',
              s.upiId != null && s.upiId!.isNotEmpty ? s.upiId! : 'Shops pay your points here',
              () => _edit('upiId', 'Your UPI ID', initial: s.upiId, hint: 'name@ybl'),
              subColor: s.upiId != null && s.upiId!.isNotEmpty ? VP.blue : VP.muted,
            ),
            row(Icons.translate, context.t('language'), languages.firstWhere((l) => l.$1 == s.language).$2, () async {
              await Navigator.push(context, MaterialPageRoute(builder: (_) => const LanguageScreen(popOnDone: true)));
              if (!context.mounted) return;
              try {
                await context.read<ApiClient>().patch('me/customer', {'language': context.read<Session>().language});
              } catch (_) {}
            }),
            row(Icons.work_outline, 'Profession', 'Shops can give offers by profession', () async {
              final p = await showModalBottomSheet<String>(
                context: context,
                builder: (ctx) => ListView(shrinkWrap: true, children: [for (final e in professions.entries) ListTile(title: Text(e.value), onTap: () => Navigator.pop(ctx, e.key))]),
              );
              if (p != null && context.mounted) {
                try {
                  await context.read<ApiClient>().patch('me/customer', {'profession': p});
                  if (context.mounted) showOk(context, 'Saved');
                } catch (e) {
                  if (context.mounted) showError(context, e);
                }
              }
            }),
          ]),
        ),
        const SizedBox(height: 12),
        WhiteCard(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Column(children: [
            row(Icons.storefront_outlined, 'My page on merepoints.in', 'Customers in your city find you and your work', () => Navigator.push(context, MaterialPageRoute(builder: (_) => const ProProfileScreen()))),
            row(Icons.swap_horiz, context.t('switch_role'), s.shops.isEmpty ? 'Own a shop? Register it here' : 'Go to ${s.shops.first.name}', s.chooseRoleAgain),
            row(Icons.help_outline, 'Help & support', 'support@icca.co.in', () => launchUrl(Uri.parse('mailto:support@icca.co.in?subject=Mere%20Points%20help'))),
            row(Icons.policy_outlined, 'Terms & privacy', 'merepoints.in', () => launchUrl(Uri.parse('https://merepoints.in/privacy/'), mode: LaunchMode.externalApplication)),
          ]),
        ),
        const SizedBox(height: 16),
        Center(child: TextButton(onPressed: s.signOut, child: Text(context.t('log_out'), style: const TextStyle(color: VP.red, fontSize: 16, fontWeight: FontWeight.w700)))),
        Center(child: TextButton(onPressed: () => _deleteAccount(context, s), child: const Text('Delete my account', style: TextStyle(color: VP.muted, fontSize: 14)))),
      ]),
    );
  }

  Future<void> _deleteAccount(BuildContext context, Session s) async {
    final c = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => AlertDialog(
          title: const Text('Delete your account?'),
          content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Your name, mobile number, UPI ID and photo are removed. Points you still have at any shop are given up and cannot be brought back. Redeem them first if you want them.'),
            const SizedBox(height: 12),
            TextField(controller: c, autofocus: true, textCapitalization: TextCapitalization.characters, onChanged: (_) => set(() {}), decoration: const InputDecoration(labelText: 'Type DELETE to confirm')),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep account')),
            TextButton(onPressed: c.text.trim() == 'DELETE' ? () => Navigator.pop(ctx, true) : null, child: const Text('Delete', style: TextStyle(color: VP.red))),
          ],
        ),
      ),
    );
    if (ok != true || !context.mounted) return;
    try {
      await context.read<ApiClient>().post('me/delete-account', {'confirm': 'DELETE'});
      await s.signOut();
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }
}
