import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/api.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';

/// "Rate this shop": only for customers who earned points on a bill there. Shown on the shop's public page.
class ShopReviewCard extends StatefulWidget {
  const ShopReviewCard({super.key, required this.shopId});
  final int shopId;
  @override
  State<ShopReviewCard> createState() => _ShopReviewCardState();
}

class _ShopReviewCardState extends State<ShopReviewCard> {
  Map<String, dynamic>? _data;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await context.read<ApiClient>().get('me/shops/${widget.shopId}/review') as Map<String, dynamic>;
      if (mounted) setState(() => _data = d);
    } catch (_) {/* card simply not shown */}
  }

  @override
  Widget build(BuildContext context) {
    final d = _data;
    if (d == null || d['canReview'] != true) return const SizedBox.shrink();
    final r = d['review'] as Map<String, dynamic>?;
    final rating = (r?['rating'] as num?)?.toInt() ?? 0;
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: WhiteCard(
        onTap: () => _edit(context, rating, r?['body'] as String?),
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(r == null ? 'Rate this shop' : 'Your review', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
              const SizedBox(height: 4),
              Row(children: [for (var i = 1; i <= 5; i++) Icon(i <= rating ? Icons.star : Icons.star_border, color: VP.amber, size: 22)]),
              if (r?['body'] != null) Text('${r!['body']}', maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: VP.muted)),
              if (r?['hidden'] == true) const Text('Hidden by Mere Points', style: TextStyle(color: VP.red, fontSize: 12)),
              if (r == null) const Text('Your rating helps other Site Experts find good shops.', style: TextStyle(color: VP.muted, fontSize: 13)),
            ]),
          ),
          const Icon(Icons.chevron_right),
        ]),
      ),
    );
  }

  Future<void> _edit(BuildContext context, int rating, String? body) async {
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      builder: (_) => _ReviewSheet(shopId: widget.shopId, rating: rating, body: body),
    );
    if (saved == true) await _load();
  }
}

class _ReviewSheet extends StatefulWidget {
  const _ReviewSheet({required this.shopId, required this.rating, this.body});
  final int shopId;
  final int rating;
  final String? body;
  @override
  State<_ReviewSheet> createState() => _ReviewSheetState();
}

class _ReviewSheetState extends State<_ReviewSheet> {
  late int _rating = widget.rating;
  late final _body = TextEditingController(text: widget.body ?? '');

  @override
  void dispose() {
    _body.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, MediaQuery.of(context).viewInsets.bottom + 20),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Text('Rate this shop', style: TextStyle(fontSize: 21, fontWeight: FontWeight.w800)),
        const SizedBox(height: 4),
        const Text('Shown with your first name on the shop\'s page on merepoints.in.', style: TextStyle(color: VP.muted)),
        const SizedBox(height: 12),
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          for (var i = 1; i <= 5; i++)
            IconButton(iconSize: 40, onPressed: () => setState(() => _rating = i), icon: Icon(i <= _rating ? Icons.star : Icons.star_border, color: VP.amber)),
        ]),
        TextField(controller: _body, maxLength: 600, maxLines: 4, decoration: const InputDecoration(hintText: 'Stock, rates, delivery, behaviour… (optional)')),
        const SizedBox(height: 8),
        BusyButton(
          label: 'Save',
          onPressed: () async {
            if (_rating < 1) throw ApiException(400, 'RATING', 'Tap the stars to rate');
            final text = _body.text.trim();
            await context.read<ApiClient>().put('me/shops/${widget.shopId}/review', {'rating': _rating, 'body': text.isEmpty ? null : text});
            if (context.mounted) Navigator.pop(context, true);
          },
        ),
      ]),
    );
  }
}
