import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geocoding/geocoding.dart';
import 'package:geolocator/geolocator.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/points_math.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';

/// 4 steps: shop details → what you sell → GPS location (required) → loyalty rules.
class ShopSignupScreen extends StatefulWidget {
  const ShopSignupScreen({super.key});
  @override
  State<ShopSignupScreen> createState() => _ShopSignupScreenState();
}

class _ShopSignupScreenState extends State<ShopSignupScreen> {
  int _step = 0;

  // step 1
  final _shopName = TextEditingController();
  late final _ownerName = TextEditingController(text: context.read<Session>().name ?? '');
  final _email = TextEditingController();
  final _gst = TextEditingController();
  // step 2
  final Set<String> _cats = {};
  final _brands = TextEditingController();
  List<Map<String, dynamic>>? _allCats;
  // step 3
  Position? _pos;
  bool _locating = false;
  String? _gpsError;
  final _address = TextEditingController();
  final _landmark = TextEditingController();
  final _city = TextEditingController();
  final _state = TextEditingController();
  final _pincode = TextEditingController();
  // step 4
  double _percent = 5;
  List<RewardSlab>? _slabs;
  double _pointValue = 0.25; // replaced by Super Admin's default as soon as it loads
  bool _pointValueLocked = false;
  int _minRedeem = 500;

  static const _maxAccuracyM = 100.0;

  @override
  void initState() {
    super.initState();
    context.read<ApiClient>().get('shops/categories').then((r) {
      if (mounted) setState(() => _allCats = (r as List).cast<Map<String, dynamic>>());
    }).catchError((_) {});
    // Super Admin's value of 1 point (and whether owners may change it)
    context.read<ApiClient>().get('platform/defaults').then((r) {
      final d = r as Map<String, dynamic>;
      if (mounted) {
        setState(() {
          _pointValue = asNum(d['pointValueRupees']).toDouble();
          _pointValueLocked = d['pointValueLocked'] == true;
        });
      }
    }).catchError((_) {});
  }

  Future<void> _locate() async {
    setState(() {
      _locating = true;
      _gpsError = null;
    });
    try {
      if (!await Geolocator.isLocationServiceEnabled()) throw 'Turn on location (GPS) in your phone settings';
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
        throw 'Allow location access so customers can find your shop';
      }
      final p = await Geolocator.getCurrentPosition(desiredAccuracy: LocationAccuracy.best, timeLimit: const Duration(seconds: 25));
      setState(() => _pos = p);
      try {
        final placemarks = await Geocoding().placemarkFromCoordinates(p.latitude, p.longitude);
        final m = placemarks.firstOrNull;
        if (m != null) {
          final detectedCity = (m.locality?.isNotEmpty == true ? m.locality : m.subAdministrativeArea) ?? '';
          if (detectedCity.isNotEmpty && _city.text.isEmpty) _city.text = detectedCity;
          if (m.administrativeArea?.isNotEmpty == true && _state.text.isEmpty) _state.text = m.administrativeArea!;
          if (RegExp(r'^\d{6}$').hasMatch(m.postalCode ?? '') && _pincode.text.isEmpty) _pincode.text = m.postalCode!;
        }
      } catch (_) {}
    } catch (e) {
      setState(() => _gpsError = '$e');
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  String? _validate() {
    switch (_step) {
      case 0:
        if (_shopName.text.trim().length < 2) return 'Enter the shop name';
        if (_ownerName.text.trim().length < 2) return 'Enter the owner name';
        final gst = _gst.text.trim().toUpperCase();
        if (gst.isNotEmpty && !RegExp(r'^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$').hasMatch(gst)) return 'GST number looks wrong. Leave it empty if unsure.';
        return null;
      case 1:
        return _cats.isEmpty ? 'Pick at least one thing you sell' : null;
      case 2:
        if (_pos == null) return 'Capture your shop location. It is required.';
        if (_pos!.accuracy > _maxAccuracyM) return 'GPS is not accurate yet (${_pos!.accuracy.round()} m). Stand inside the shop and tap Refresh.';
        if (_address.text.trim().length < 3) return 'Enter shop no. and street';
        if (_city.text.trim().isEmpty || _state.text.trim().isEmpty) return 'Enter city and state';
        if (!RegExp(r'^\d{6}$').hasMatch(_pincode.text.trim())) return 'Enter a 6-digit pincode';
        return null;
      default:
        return _slabs == null ? null : slabError(_slabs!);
    }
  }

  Future<void> _next() async {
    final err = _validate();
    if (err != null) throw ApiException(400, 'FORM', err);
    if (_step < 3) {
      setState(() => _step++);
      if (_step == 2 && _pos == null) _locate();
      return;
    }
    final api = context.read<ApiClient>();
    final session = context.read<Session>();
    final r = await api.post('shops', {
      'name': _shopName.text.trim(),
      'ownerName': _ownerName.text.trim(),
      if (_email.text.trim().isNotEmpty) 'email': _email.text.trim(),
      if (_gst.text.trim().isNotEmpty) 'gstNumber': _gst.text.trim().toUpperCase(),
      'categories': _cats.toList(),
      if (_brands.text.trim().isNotEmpty) 'brandsNote': _brands.text.trim(),
      'location': {'lat': _pos!.latitude, 'lng': _pos!.longitude, 'accuracyM': _pos!.accuracy},
      'address': {
        'line': _address.text.trim(),
        if (_landmark.text.trim().isNotEmpty) 'landmark': _landmark.text.trim(),
        'city': _city.text.trim(),
        'state': _state.text.trim(),
        'pincode': _pincode.text.trim(),
      },
      'loyalty': {'rewardPercent': _percent, 'rewardSlabs': _slabs?.map((s) => s.toJson()).toList(), 'pointValueRupees': _pointValue, 'minRedeemPoints': _minRedeem, 'maxPointsPerBill': null, 'maxRedeemPoints': null, 'expiryDays': 365},
    }) as Map<String, dynamic>;
    await session.refresh();
    await session.switchTo(ActiveRole.shop(r['id'] as int));
    if (mounted) Navigator.of(context).popUntil((r) => r.isFirst);
  }

  Widget _stepBody() {
    switch (_step) {
      case 0:
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const InfoNote('Customers see your logo on their points card. You can add it later in Settings.'),
          const SizedBox(height: 16),
          TextField(controller: _shopName, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Shop name')),
          const SizedBox(height: 14),
          TextField(controller: _ownerName, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Owner name')),
          const SizedBox(height: 14),
          InputDecorator(
            decoration: const InputDecoration(labelText: 'Mobile'),
            child: Text('+91 ${prettyMobile(context.read<Session>().mobile)}   ✓ verified', style: const TextStyle(fontSize: 16)),
          ),
          const SizedBox(height: 14),
          TextField(controller: _email, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Email (for reports)')),
          const SizedBox(height: 14),
          TextField(
            controller: _gst,
            textCapitalization: TextCapitalization.characters,
            inputFormatters: [LengthLimitingTextInputFormatter(15)],
            decoration: const InputDecoration(labelText: 'GST number (optional)', hintText: '06ABCDE1234F1Z5'),
          ),
        ]);
      case 1:
        if (_allCats == null) return const Padding(padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator()));
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('Pick all that apply. Customers find you by these.', style: TextStyle(color: VP.muted)),
          const SizedBox(height: 14),
          ChoiceChips<String>(
            multi: true,
            options: {for (final c in _allCats!) '${c['code']}': '${c['name']}'},
            selected: _cats,
            onTap: (c) => setState(() => _cats.contains(c) ? _cats.remove(c) : _cats.add(c)),
          ),
          const SizedBox(height: 18),
          TextField(controller: _brands, decoration: const InputDecoration(labelText: 'Main brands you stock (optional)')),
        ]);
      case 2:
        final ok = _pos != null && _pos!.accuracy <= _maxAccuracyM;
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: ok ? VP.greenSoft : VP.ground, borderRadius: BorderRadius.circular(16), border: Border.all(color: ok ? VP.green : VP.line)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Icon(ok ? Icons.gps_fixed : Icons.gps_not_fixed, color: ok ? VP.green : VP.muted),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    _locating ? 'Getting your location…' : _pos == null ? (_gpsError ?? 'Location not captured yet') : ok ? 'GPS location captured · accurate to ${_pos!.accuracy.round()} m' : 'Accuracy ${_pos!.accuracy.round()} m — need ${_maxAccuracyM.round()} m or better',
                    style: TextStyle(fontWeight: FontWeight.w700, color: ok ? VP.green : VP.ink),
                  ),
                ),
              ]),
              if (_pos != null) ...[
                const SizedBox(height: 6),
                Text('${_pos!.latitude.toStringAsFixed(6)}, ${_pos!.longitude.toStringAsFixed(6)}', style: const TextStyle(color: VP.muted)),
                TextButton.icon(
                  onPressed: () => launchUrl(Uri.parse('https://maps.google.com/?q=${_pos!.latitude},${_pos!.longitude}'), mode: LaunchMode.externalApplication),
                  icon: const Icon(Icons.map_outlined),
                  label: const Text('Check on map'),
                ),
              ],
              const SizedBox(height: 4),
              OutlinedButton.icon(
                onPressed: _locating ? null : _locate,
                icon: const Icon(Icons.my_location),
                label: Text(_pos == null ? 'Use my current location' : 'Refresh location'),
              ),
            ]),
          ),
          const SizedBox(height: 6),
          const InfoNote('Stand inside your shop when you do this. We check it before approval.'),
          const SizedBox(height: 16),
          TextField(controller: _address, decoration: const InputDecoration(labelText: 'Shop no. & street')),
          const SizedBox(height: 12),
          TextField(controller: _landmark, decoration: const InputDecoration(labelText: 'Landmark')),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(child: TextField(controller: _city, decoration: const InputDecoration(labelText: 'City'))),
            const SizedBox(width: 10),
            Expanded(child: TextField(controller: _state, decoration: const InputDecoration(labelText: 'State'))),
          ]),
          const SizedBox(height: 12),
          TextField(controller: _pincode, keyboardType: TextInputType.number, inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)], decoration: const InputDecoration(labelText: 'Pincode')),
        ]);
      default:
        return LoyaltyRulesEditor(
          percent: _percent,
          slabs: _slabs,
          onSlabsChanged: (s) => setState(() => _slabs = s),
          pointValue: _pointValue,
          pointValueLocked: _pointValueLocked,
          minRedeem: _minRedeem,
          onChanged: (p, v, m) => setState(() {
            _percent = p;
            _pointValue = v;
            _minRedeem = m;
          }),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    const titles = ['Shop details', 'What do you sell?', 'Shop location', 'Your loyalty rules'];
    return PopScope(
      canPop: _step == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) setState(() => _step--);
      },
      child: Scaffold(
        backgroundColor: Colors.white,
        appBar: AppBar(
          title: const Text('Register your shop'),
          actions: [Padding(padding: const EdgeInsets.only(right: 16), child: Center(child: Text('Step ${_step + 1} of 4', style: const TextStyle(color: VP.muted))))],
        ),
        body: Column(children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Row(children: [
              for (var i = 0; i < 4; i++)
                Expanded(child: Container(height: 5, margin: EdgeInsets.only(right: i < 3 ? 6 : 0), decoration: BoxDecoration(color: i <= _step ? VP.blue : VP.line, borderRadius: BorderRadius.circular(3)))),
            ]),
          ),
          Expanded(
            child: ListView(padding: const EdgeInsets.all(20), children: [
              Row(children: [
                Text(titles[_step], style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
                if (_step == 2) const Padding(padding: EdgeInsets.only(left: 8), child: Text('Required', style: TextStyle(color: VP.red, fontWeight: FontWeight.w700))),
              ]),
              const SizedBox(height: 12),
              _stepBody(),
            ]),
          ),
          BottomAction(
            note: _step == 3 ? 'More rules (max per bill, expiry) in Settings later' : null,
            child: BusyButton(label: ['Next: what do you sell?', 'Next: shop location', 'Next: loyalty rules', 'Submit for approval'][_step], onPressed: _next),
          ),
        ]),
      ),
    );
  }
}

/// Used in sign-up step 4 and in Settings: % per bill, value of 1 point, minimum to redeem.
/// Step 4 of sign-up and Settings › Loyalty rules.
/// Reward is either one % for every bill, or ranges by bill amount ("₹0+ 2%, ₹10,000+ 5%, ₹20,000+ 7%").
class LoyaltyRulesEditor extends StatelessWidget {
  const LoyaltyRulesEditor({
    super.key, required this.percent, required this.pointValue, required this.minRedeem, required this.onChanged,
    this.slabs, this.onSlabsChanged, this.draftSlabs, this.pointValueLocked = false,
  });
  final double percent;
  final double pointValue;
  /// Super Admin fixed the value of 1 point for every shop: show it, do not let the owner change it.
  final bool pointValueLocked;
  final int minRedeem;
  final void Function(double percent, double pointValue, int minRedeem) onChanged;
  /// null = one % for all bills.
  final List<RewardSlab>? slabs;
  final ValueChanged<List<RewardSlab>?>? onSlabsChanged;
  /// Ranges the owner had before switching to "one % for all": coming back restores them instead of resetting to defaults.
  final List<RewardSlab>? draftSlabs;

  static const _steps = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0, 7.5, 8.0, 10.0, 12.0, 15.0, 20.0];
  static String pct(double p) => p == p.roundToDouble() ? '${p.round()}%' : '$p%';

  @override
  Widget build(BuildContext context) {
    final i = _steps.indexWhere((s) => s >= percent);
    final byAmount = slabs != null;
    final examples = byAmount
        ? [for (final s in slabs!.take(3)) s.fromRupees == 0 ? 5000.0 : s.fromRupees + 5000]
        : [10000.0];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const Text('1. Points per bill', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
      if (onSlabsChanged != null) ...[
        const SizedBox(height: 8),
        Segmented(
          labels: const ['One % for all bills', '% by bill amount'],
          index: byAmount ? 1 : 0,
          onChanged: (i) => onSlabsChanged!(i == 1
              ? (draftSlabs != null && draftSlabs!.length >= 2
                  ? [for (final s in draftSlabs!) RewardSlab(s.fromRupees, s.percent)]
                  : [RewardSlab(0, percent), RewardSlab(10000, (percent + 2).clamp(0.5, 50).toDouble()), RewardSlab(20000, (percent + 4).clamp(0.5, 50).toDouble())])
              : null),
        ),
      ],
      const SizedBox(height: 10),
      if (!byAmount) ...[
        Row(children: [
          _RoundBtn(icon: Icons.remove, onTap: i > 0 ? () => onChanged(_steps[i - 1], pointValue, minRedeem) : null),
          Expanded(child: Center(child: Text(pct(percent), style: const TextStyle(fontSize: 36, fontWeight: FontWeight.w800, color: VP.blue)))),
          _RoundBtn(icon: Icons.add, filled: true, onTap: i >= 0 && i < _steps.length - 1 ? () => onChanged(_steps[i + 1], pointValue, minRedeem) : null),
        ]),
        const Center(child: Text('of the bill amount, given as points', style: TextStyle(color: VP.muted))),
      ] else
        SlabEditor(slabs: slabs!, onChanged: (s) => onSlabsChanged!(s)),
      const SizedBox(height: 18),
      const Text('2. Value of 1 point at your shop', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
      const SizedBox(height: 8),
      if (pointValueLocked)
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: VP.blue.withOpacity(0.07), borderRadius: BorderRadius.circular(14)),
          child: Row(children: [
            const Icon(Icons.lock_outline, color: VP.blue),
            const SizedBox(width: 10),
            Expanded(child: Text('1 point = ${rupees(pointValue)}. Mere Points sets this value for every shop.', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600))),
          ]),
        )
      else
        ChoiceChips<double>(
          options: {0.25: '₹0.25', 0.5: '₹0.50', 1.0: '₹1', if (![0.25, 0.5, 1.0].contains(pointValue)) pointValue: rupees(pointValue)},
          selected: {pointValue},
          onTap: (v) => onChanged(percent, v, minRedeem),
        ),
      const SizedBox(height: 18),
      const Text('3. Minimum points to redeem', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
      const SizedBox(height: 8),
      ChoiceChips<int>(options: const {200: '200', 500: '500', 1000: '1,000', 2000: '2,000'}, selected: {minRedeem}, onTap: (m) => onChanged(percent, pointValue, m)),
      const SizedBox(height: 18),
      Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: VP.greenSoft, borderRadius: BorderRadius.circular(16)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('What your customer gets', style: TextStyle(fontWeight: FontWeight.w600, color: Color(0xFF3C4856))),
          const SizedBox(height: 4),
          for (final amt in examples)
            Builder(builder: (_) {
              final p = previewPoints(amountRupees: amt, rewardPercent: percent, slabs: slabs);
              return Padding(
                padding: const EdgeInsets.only(bottom: 2),
                child: Text.rich(TextSpan(style: const TextStyle(fontSize: 16, height: 1.35), children: [
                  const TextSpan(text: 'Buys for '),
                  TextSpan(text: rupees(amt), style: const TextStyle(fontWeight: FontWeight.w800)),
                  TextSpan(text: byAmount ? ' (${pct(p.percent)})' : ''),
                  const TextSpan(text: ' → '),
                  TextSpan(text: '${pts(p.points)} points', style: const TextStyle(fontWeight: FontWeight.w800, color: VP.green)),
                  const TextSpan(text: ' worth '),
                  TextSpan(text: rupees(p.points * pointValue), style: const TextStyle(fontWeight: FontWeight.w800, color: VP.green)),
                ])),
              );
            }),
          const SizedBox(height: 4),
          Text(
            byAmount
                ? 'Your real cost: ${pct(slabs!.first.percent * pointValue)} to ${pct(slabs!.last.percent * pointValue)} of sales · cash out from ${pts(minRedeem)} points'
                : 'Your real cost: ${pct(percent * pointValue)} of sales · cash out from ${pts(minRedeem)} points (${rupees(minRedeem * pointValue)})',
            style: const TextStyle(fontSize: 14, color: Color(0xFF3C4856)),
          ),
        ]),
      ),
    ]);
  }
}

/// Rows of "From ₹ … get … %". The first starts at ₹0; + adds a range above the last one.
class SlabEditor extends StatefulWidget {
  const SlabEditor({super.key, required this.slabs, required this.onChanged});
  final List<RewardSlab> slabs;
  final ValueChanged<List<RewardSlab>> onChanged;
  @override
  State<SlabEditor> createState() => _SlabEditorState();
}

class _SlabEditorState extends State<SlabEditor> {
  late List<(TextEditingController, TextEditingController)> _rows;

  @override
  void initState() {
    super.initState();
    _rows = [for (final s in widget.slabs) _row(s)];
  }

  (TextEditingController, TextEditingController) _row(RewardSlab s) => (
        TextEditingController(text: s.fromRupees.round().toString()),
        TextEditingController(text: LoyaltyRulesEditor.pct(s.percent).replaceAll('%', '')),
      );

  @override
  void dispose() {
    for (final r in _rows) {
      r.$1.dispose();
      r.$2.dispose();
    }
    super.dispose();
  }

  List<RewardSlab> _values() => [
        for (final (i, r) in _rows.indexed)
          RewardSlab(i == 0 ? 0 : (double.tryParse(r.$1.text) ?? 0), double.tryParse(r.$2.text) ?? 0),
      ];

  void _emit() => widget.onChanged(_values());

  void _add() {
    final v = _values();
    final last = v.last;
    setState(() => _rows.add(_row(RewardSlab(last.fromRupees + 10000, (last.percent + 1).clamp(0.5, 50).toDouble()))));
    _emit();
  }

  void _remove(int i) {
    final r = _rows.removeAt(i);
    r.$1.dispose();
    r.$2.dispose();
    setState(() {});
    _emit();
  }

  @override
  Widget build(BuildContext context) {
    final v = _values();
    final err = slabError(v);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      for (final (i, r) in _rows.indexed)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(
              flex: 5,
              child: i == 0
                  ? const InputDecorator(decoration: InputDecoration(labelText: 'Bill from'), child: Text('₹0', style: TextStyle(fontSize: 16)))
                  : TextField(
                      controller: r.$1,
                      keyboardType: TextInputType.number,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      decoration: const InputDecoration(labelText: 'Bill from', prefixText: '₹ '),
                      onChanged: (_) => _emit(),
                    ),
            ),
            const SizedBox(width: 8),
            Expanded(
              flex: 3,
              child: TextField(
                controller: r.$2,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[\d.]'))],
                decoration: const InputDecoration(labelText: 'Points', suffixText: '%'),
                onChanged: (_) => _emit(),
              ),
            ),
            SizedBox(
              width: 44,
              child: _rows.length > 2
                  ? IconButton(onPressed: () => _remove(i), icon: const Icon(Icons.delete_outline, color: VP.muted), tooltip: 'Remove range')
                  : null,
            ),
          ]),
        ),
      for (final (i, s) in v.indexed)
        Text(
          i < v.length - 1
              ? '${rupees(s.fromRupees)} – ${rupees(v[i + 1].fromRupees > s.fromRupees ? v[i + 1].fromRupees - 1 : s.fromRupees)}: ${LoyaltyRulesEditor.pct(s.percent)}'
              : '${rupees(s.fromRupees)} and above: ${LoyaltyRulesEditor.pct(s.percent)}',
          style: const TextStyle(color: VP.muted, fontSize: 13),
        ),
      if (err != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(err, style: const TextStyle(color: VP.red))),
      const SizedBox(height: 6),
      if (_rows.length < 10)
        Align(
          alignment: Alignment.centerLeft,
          child: OutlinedButton.icon(onPressed: _add, icon: const Icon(Icons.add), label: const Text('Add range')),
        ),
      const SizedBox(height: 4),
      const Text('The range a bill falls in sets the % for the whole bill.', style: TextStyle(color: VP.muted, fontSize: 13)),
    ]);
  }
}

class _RoundBtn extends StatelessWidget {
  const _RoundBtn({required this.icon, required this.onTap, this.filled = false});
  final IconData icon;
  final VoidCallback? onTap;
  final bool filled;
  @override
  Widget build(BuildContext context) => SizedBox(
        width: 52,
        height: 52,
        child: filled
            ? FilledButton(style: FilledButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(52, 52), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))), onPressed: onTap, child: Icon(icon))
            : OutlinedButton(style: OutlinedButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(52, 52), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))), onPressed: onTap, child: Icon(icon)),
      );
}
