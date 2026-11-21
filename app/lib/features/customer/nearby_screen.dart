import 'dart:async';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:provider/provider.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/points_math.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import 'shop_profile_screen.dart';

/// Every approved shop near the customer, sorted by distance. Category filter + name search.
class NearbyScreen extends StatefulWidget {
  const NearbyScreen({super.key, this.embedded = false});

  /// Inside Explore's tabs: no own app bar.
  final bool embedded;
  @override
  State<NearbyScreen> createState() => _NearbyScreenState();
}

class _NearbyScreenState extends State<NearbyScreen> {
  Position? _pos;
  String? _locError;
  String? _category;
  String _search = '';
  int _radius = 5;
  Timer? _debounce;
  final _key = GlobalKey<AsyncViewState<List<dynamic>>>();
  Map<String, String> _cats = {};

  @override
  void initState() {
    super.initState();
    _locate();
    context.read<ApiClient>().get('shops/categories').then((r) {
      if (mounted) setState(() => _cats = {for (final c in (r as List)) '${c['code']}': '${c['name']}'});
    }).catchError((_) {});
  }

  Future<void> _locate() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) throw 'Turn on location to see shops near you';
      var p = await Geolocator.checkPermission();
      if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
      if (p == LocationPermission.denied || p == LocationPermission.deniedForever) throw 'Allow location to see shops near you';
      final pos = await Geolocator.getLastKnownPosition() ?? await Geolocator.getCurrentPosition(desiredAccuracy: LocationAccuracy.medium);
      setState(() {
        _pos = pos;
        _locError = null;
      });
      _key.currentState?.reload();
    } catch (e) {
      setState(() => _locError = '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient>();
    return Scaffold(
      appBar: widget.embedded ? null : AppBar(title: const Text('Shops near you')),
      body: Column(children: [
        Container(
          color: Colors.white,
          padding: const EdgeInsets.fromLTRB(0, 12, 0, 10),
          child: Column(children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: TextField(
                decoration: const InputDecoration(
                  prefixIcon: Icon(Icons.search),
                  hintText: 'Search shop name',
                ),
                onChanged: (v) {
                  _debounce?.cancel();
                  _debounce = Timer(const Duration(milliseconds: 350), () {
                    _search = v.trim();
                    _key.currentState?.reload();
                  });
                },
              ),
            ),
            const SizedBox(height: 10),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(children: [
                Container(
                  height: 38,
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF0F4F8),
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: const Color(0xFFCBD3DC)),
                  ),
                  child: DropdownButtonHideUnderline(
                    child: DropdownButton<int>(
                      value: _radius,
                      icon: const Icon(Icons.keyboard_arrow_down, size: 18, color: VP.muted),
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: VP.ink),
                      items: const [2, 5, 10, 25].map((r) => DropdownMenuItem(value: r, child: Text('$r km'))).toList(),
                      onChanged: (v) {
                        if (v != null) {
                          setState(() => _radius = v);
                          _key.currentState?.reload();
                        }
                      },
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Container(width: 1, height: 26, color: VP.line),
                const SizedBox(width: 8),
                for (final e in {null: 'All', ..._cats}.entries) ...[
                  ChoiceChip(
                    label: Text(e.value),
                    selected: _category == e.key,
                    onSelected: (_) {
                      setState(() => _category = e.key);
                      _key.currentState?.reload();
                    },
                  ),
                  const SizedBox(width: 8),
                ],
              ]),
            ),
          ]),
        ),
        Expanded(
          child: _pos == null
              ? (_locError != null
                  ? ErrorRetry(error: _locError!, onRetry: _locate)
                  : const Center(child: CircularProgressIndicator()))
              : AsyncView<List<dynamic>>(
                  key: _key,
                  load: () async => await api.get('discover/shops', query: {
                    'lat': _pos!.latitude, 'lng': _pos!.longitude, 'radiusKm': _radius, 'category': _category, 'search': _search,
                  }) as List,
                  builder: (context, list, reload) => list.isEmpty
                      ? ListView(children: const [Padding(padding: EdgeInsets.all(40), child: Center(child: Text('No Mere Points shops here yet. Try a bigger distance.', textAlign: TextAlign.center, style: TextStyle(color: VP.muted))))])
                      : ListView.builder(
                          padding: const EdgeInsets.only(top: 10, bottom: 100),
                          itemCount: list.length,
                          itemBuilder: (_, i) {
                            final s = list[i] as Map<String, dynamic>;
                            final offer = s['offer'] as Map<String, dynamic>?;
                            final mine = s['myPoints'];
                            final tag = offer != null
                                ? '${asNum(offer['multiplier'])}x offer live${mine != null ? ' · you have ${pts(asNum(mine))}' : ''}'
                                : mine != null
                                    ? 'You have ${pts(asNum(mine))} points'
                                    : s['giftsFrom'] != null
                                        ? 'Gifts from ${pts(asNum(s['giftsFrom']))} pts'
                                        : 'New for you · join on first bill';
                            return Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: WhiteCard(
                                padding: const EdgeInsets.all(12),
                                onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ShopProfileScreen(shopId: s['id'] as int))),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    ShopLogo(name: '${s['name']}', url: s['logoUrl'] as String?, size: 48),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Row(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Expanded(
                                                child: Text(
                                                  '${s['name']}',
                                                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                                                  maxLines: 1,
                                                  overflow: TextOverflow.ellipsis,
                                                ),
                                              ),
                                              if (s['km'] != null) ...[
                                                const SizedBox(width: 8),
                                                Container(
                                                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                                                  decoration: BoxDecoration(
                                                    color: const Color(0xFFF0F4F8),
                                                    borderRadius: BorderRadius.circular(6),
                                                  ),
                                                  child: Row(
                                                    mainAxisSize: MainAxisSize.min,
                                                    children: [
                                                      const Icon(Icons.location_on_outlined, size: 12, color: VP.muted),
                                                      const SizedBox(width: 2),
                                                      Text(
                                                        '${s['km']} km',
                                                        style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: Color(0xFF3C4856)),
                                                      ),
                                                    ],
                                                  ),
                                                ),
                                              ],
                                            ],
                                          ),
                                          const SizedBox(height: 3),
                                          Text(
                                            '${(s['categories'] as List).take(2).map((c) => _cats[c] ?? c).join(' · ')} · ${rateText(s)} back · 1 pt = ${rupees(asNum(s['pointValueRupees']))}',
                                            style: const TextStyle(fontSize: 13, color: VP.muted),
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                          ),
                                          const SizedBox(height: 6),
                                          Container(
                                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                            decoration: BoxDecoration(
                                              color: offer != null ? VP.amberSoft : mine != null ? VP.blueSoft : VP.greenSoft,
                                              borderRadius: BorderRadius.circular(6),
                                            ),
                                            child: Text(
                                              tag,
                                              style: TextStyle(
                                                fontSize: 12,
                                                fontWeight: FontWeight.w700,
                                                color: offer != null ? VP.amberText : mine != null ? VP.blue : VP.green,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            );
                          },
                        ),
                ),
        ),
      ]),
    );
  }
}
