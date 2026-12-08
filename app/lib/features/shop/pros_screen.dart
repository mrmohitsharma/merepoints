import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/api.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';

/// Owner recommends their own customers who have a public page (painters, carpenters…) in the shop's city.
/// "Recommended by <shop>" then shows on that person's page on merepoints.in. Only verified, published shop pages can recommend.
class ShopProsScreen extends StatefulWidget {
  const ShopProsScreen({super.key});
  @override
  State<ShopProsScreen> createState() => _ShopProsScreenState();
}

class _ShopProsScreenState extends State<ShopProsScreen> {
  final _key = GlobalKey<AsyncViewState<Map<String, dynamic>>>();
  final _busy = <int>{};

  Future<void> _set(Map<String, dynamic> p, bool on) async {
    final id = (p['id'] as num).toInt();
    setState(() => _busy.add(id));
    try {
      await context.read<ApiClient>().put('shop/pros/$id', {'recommended': on}, shop: true);
      await _key.currentState?.reload();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy.remove(id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return Scaffold(
      appBar: AppBar(title: const Text('Recommend Site Experts')),
      body: AsyncView<Map<String, dynamic>>(
        key: _key,
        load: () async => await api.sget('pros') as Map<String, dynamic>,
        builder: (context, d, reload) {
          final pros = ((d['pros'] as List?) ?? const []).cast<Map<String, dynamic>>();
          final can = d['canRecommend'] == true;
          return ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 100), children: [
            const InfoNote('Your customers with a page on merepoints.in. A recommendation shows "Recommended by your shop" on their page and helps them get work.',
                icon: Icons.thumb_up_alt_outlined),
            const SizedBox(height: 10),
            if (d['hasPage'] != true)
              const InfoNote('Your shop does not have a public page yet. Ask Mere Points to make one.', icon: Icons.storefront_outlined, color: VP.amberText, bg: VP.amberSoft)
            else if (!can)
              const InfoNote('Only verified shop pages can recommend. Mere Points verifies your page after checking your shop.', icon: Icons.verified_outlined, color: VP.amberText, bg: VP.amberSoft),
            const SizedBox(height: 6),
            if (pros.isEmpty)
              const Padding(
                padding: EdgeInsets.only(top: 40),
                child: Text('None of your customers in your city has a page yet. They can make one in the app: Profile → My page on merepoints.in.',
                    textAlign: TextAlign.center, style: TextStyle(color: VP.muted)),
              ),
            for (final p in pros)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: WhiteCard(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                  child: SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text('${p['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text('${p['trade']}${p['added_by'] == 'admin' ? ' · added by Mere Points' : ''}', style: const TextStyle(color: VP.muted)),
                    value: p['recommended'] == true,
                    onChanged: _busy.contains((p['id'] as num).toInt()) || (!can && p['recommended'] != true) ? null : (v) => _set(p, v),
                  ),
                ),
              ),
          ]);
        },
      ),
    );
  }
}
