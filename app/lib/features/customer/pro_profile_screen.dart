import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../core/upload.dart';
import '../../widgets/common.dart';

/// A Site Expert's own public page on merepoints.in (painter, carpenter, plumber…).
/// Customers in the city find the page and reach the person through Mere Points: the phone number is never shown.
/// The first save and every later change wait for approval by Mere Points; an approved page stays live meanwhile.
class ProProfileScreen extends StatefulWidget {
  const ProProfileScreen({super.key});
  @override
  State<ProProfileScreen> createState() => _ProProfileScreenState();
}

const _site = 'https://merepoints.in';

class _ProProfileScreenState extends State<ProProfileScreen> {
  Map<String, dynamic>? _options;
  Map<String, dynamic>? _mine;
  Object? _error;
  bool _editing = false;

  // form
  final _name = TextEditingController();
  final _about = TextEditingController();
  final _rate = TextEditingController();
  final _years = TextEditingController();
  String? _city;
  String? _trade;
  final _moreTrades = <String>[];
  final _areaIds = <int>[];
  final _tasks = <({TextEditingController name, TextEditingController price})>[];
  final _photos = <Map<String, dynamic>>[];
  bool _uploading = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final c in [_name, _about, _rate, _years]) {
      c.dispose();
    }
    for (final t in _tasks) {
      t.name.dispose();
      t.price.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    final api = context.read<ApiClient>();
    try {
      final r = await Future.wait([api.get('me/pro/options'), api.get('me/pro')]);
      if (!mounted) return;
      setState(() {
        _options = r[0] as Map<String, dynamic>;
        _mine = r[1] as Map<String, dynamic>;
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Map<String, dynamic>? get _profile => _mine?['profile'] as Map<String, dynamic>?;
  List<Map<String, dynamic>> _list(String k) => ((_options?[k] as List?) ?? const []).cast<Map<String, dynamic>>();

  /// Fill the form from the profile, or from the changes waiting for approval (those are what the person last saved).
  void _startEdit() {
    final p = _profile;
    final e = p?['pending_edit'] as Map<String, dynamic>?;
    String? s(String camel, String snake) => (e != null ? e[camel] : p?[snake])?.toString();
    _name.text = s('name', 'name') ?? '';
    _about.text = s('about', 'about') ?? '';
    _rate.text = s('startingRate', 'starting_rate') ?? '';
    _years.text = s('experienceYears', 'experience_years') ?? '';
    _city = s('citySlug', 'city_slug') ?? (_list('cities').isNotEmpty ? '${_list('cities').first['slug']}' : null);
    _trade = s('trade', 'trade_slug');
    _moreTrades
      ..clear()
      ..addAll(e != null
          ? ((e['moreTrades'] as List?) ?? const []).map((x) => '$x')
          : ((p?['trades'] as List?) ?? const []).map((x) => '$x').where((x) => x != _trade));
    _areaIds
      ..clear()
      ..addAll(((e != null ? e['areaIds'] : p?['area_ids']) as List? ?? const []).map((x) => asNum(x).toInt()));
    for (final t in _tasks) {
      t.name.dispose();
      t.price.dispose();
    }
    _tasks
      ..clear()
      ..addAll(((e != null ? e['tasks'] : p?['tasks']) as List? ?? const []).cast<Map>().map((t) =>
          (name: TextEditingController(text: '${t['name'] ?? ''}'), price: TextEditingController(text: '${t['price'] ?? ''}'))));
    _photos
      ..clear()
      ..addAll(((e != null ? e['photos'] : p?['photos']) as List? ?? const []).cast<Map>().map((x) => Map<String, dynamic>.from(x)));
    setState(() => _editing = true);
  }

  Future<void> _addPhoto() async {
    setState(() => _uploading = true);
    try {
      final r = await pickAndUploadPhotoSized(context, context.read<ApiClient>(), purpose: 'pro');
      if (r != null && mounted) setState(() => _photos.add({'url': r.url, 'w': r.w, 'h': r.h}));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _save() async {
    if (_trade == null) throw ApiException(400, 'TRADE', 'Pick your main work');
    if (_city == null) throw ApiException(400, 'CITY', 'Pick your city');
    final body = {
      'name': _name.text.trim(),
      'citySlug': _city,
      'trade': _trade,
      'moreTrades': _moreTrades.where((t) => t != _trade).take(2).toList(),
      'areaIds': _areaIds,
      'experienceYears': int.tryParse(_years.text.trim()),
      'about': _about.text.trim(),
      'startingRate': _rate.text.trim(),
      'tasks': [
        for (final t in _tasks)
          if (t.name.text.trim().length >= 2) {'name': t.name.text.trim(), 'price': t.price.text.trim()},
      ],
      'photos': _photos,
    };
    final r = await context.read<ApiClient>().put('me/pro', body) as Map<String, dynamic>;
    if (!mounted) return;
    setState(() {
      _mine = r;
      _editing = false;
    });
    showOk(context, 'Saved. Mere Points will check it and put it live.');
  }

  Future<void> _remove() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Remove your page?'),
        content: const Text('Your page comes off merepoints.in and shops stop recommending you. Your points and wallets are not touched.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: VP.red), onPressed: () => Navigator.pop(ctx, true), child: const Text('Remove')),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    try {
      final r = await context.read<ApiClient>().delete('me/pro') as Map<String, dynamic>;
      if (mounted) setState(() => _mine = r);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My page on merepoints.in')),
      body: _error != null
          ? ErrorRetry(error: _error!, onRetry: _load)
          : _mine == null
              ? const Center(child: CircularProgressIndicator())
              : _editing
                  ? _form()
                  : _view(),
    );
  }

  // ---------------------------------------------------------------- view
  Widget _view() {
    final p = _profile;
    final status = '${p?['status'] ?? ''}';
    if (p == null || status == 'removed') {
      return ListView(padding: const EdgeInsets.all(16), children: [
        WhiteCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Get your own page', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            const SizedBox(height: 6),
            const Text('Customers in your city search for painters, carpenters, plumbers and more on merepoints.in. '
                'Your page shows your work, areas, photos and the shops that recommend you.'),
            const SizedBox(height: 8),
            const InfoNote('Your phone number is never shown. Customers reach you through Mere Points.', icon: Icons.lock_outline),
            const SizedBox(height: 14),
            FilledButton(onPressed: _startEdit, child: Text(status == 'removed' ? 'Make my page again' : 'Make my page')),
          ]),
        ),
      ]);
    }
    final trades = {for (final t in _list('trades')) '${t['slug']}': '${t['singular']}'};
    final cities = {for (final c in _list('cities')) '${c['slug']}': '${c['name']}'};
    final url = '$_site/${p['city_slug']}/${p['trade_slug']}/${p['slug']}/';
    final leads = ((_mine?['leads'] as List?) ?? const []).cast<Map<String, dynamic>>();
    final proActive = p['pro_active'] == true;
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 100), children: [
        _statusCard(p),
        const SizedBox(height: 10),
        WhiteCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Text('${p['name']}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800))),
              if (p['verified_at'] != null) const Chip(label: Text('Verified'), avatar: Icon(Icons.verified, size: 18, color: VP.green)),
            ]),
            Text([trades['${p['trade_slug']}'] ?? p['trade_slug'], cities['${p['city_slug']}'] ?? p['city_slug'],
              if (p['experience_years'] != null) '${p['experience_years']} years'].join(' · '), style: const TextStyle(color: VP.muted)),
            if (p['about'] != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text('${p['about']}')),
            if ((p['photos'] as List?)?.isNotEmpty == true) ...[
              const SizedBox(height: 10),
              SizedBox(
                height: 90,
                child: ListView(scrollDirection: Axis.horizontal, children: [
                  for (final ph in (p['photos'] as List).cast<Map>())
                    Padding(padding: const EdgeInsets.only(right: 8), child: ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.network('${ph['url']}', height: 90, fit: BoxFit.cover))),
                ]),
              ),
            ],
            const SizedBox(height: 12),
            Wrap(spacing: 8, runSpacing: 4, children: [
              FilledButton.icon(onPressed: _startEdit, icon: const Icon(Icons.edit_outlined, size: 18), label: const Text('Edit')),
              if (status == 'approved')
                OutlinedButton.icon(onPressed: () => launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication), icon: const Icon(Icons.open_in_new, size: 18), label: const Text('Open page')),
              if (status == 'approved')
                OutlinedButton.icon(
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: url));
                    if (mounted) showOk(context, 'Link copied');
                  },
                  icon: const Icon(Icons.link, size: 18),
                  label: const Text('Copy link'),
                ),
              TextButton(style: TextButton.styleFrom(foregroundColor: VP.red), onPressed: _remove, child: const Text('Remove page')),
            ]),
          ]),
        ),
        SectionTitle('Enquiries${leads.isNotEmpty ? ' (${leads.length})' : ''}'),
        if (!proActive)
          const InfoNote('On the Pro plan, customers who ask for you on the website come straight to you here. Call Mere Points to get Pro.', icon: Icons.workspace_premium_outlined)
        else if (leads.isEmpty)
          const InfoNote('No enquiries yet. Share your page link with customers and on WhatsApp.')
        else
          for (final l in leads)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: WhiteCard(
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${l['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                      if (l['message'] != null) Text('${l['message']}'),
                      Text(shortDate(l['created_at']), style: const TextStyle(fontSize: 12, color: VP.muted)),
                    ]),
                  ),
                  IconButton(icon: const Icon(Icons.call, color: VP.green), onPressed: () => launchUrl(Uri.parse('tel:+${l['phone']}'))),
                ]),
              ),
            ),
      ]),
    );
  }

  Widget _statusCard(Map<String, dynamic> p) {
    final status = '${p['status']}';
    final waiting = p['pending_edit'] != null;
    final (Color bg, Color fg, IconData icon, String text) = switch (status) {
      'approved' when waiting => (VP.amberSoft, VP.amberText, Icons.hourglass_top, 'Your page is live. Your latest changes are waiting for approval; the page shows the old version until then.'),
      'approved' => (VP.greenSoft, VP.green, Icons.check_circle_outline, 'Your page is live on merepoints.in.'),
      'rejected' => (VP.redSoft, VP.red, Icons.error_outline, 'Not approved${p['reject_reason'] != null ? ': ${p['reject_reason']}' : ''}. Fix it and save again.'),
      _ => (VP.amberSoft, VP.amberText, Icons.hourglass_top, 'Waiting for Mere Points to check and approve your page. We may call you.'),
    };
    return InfoNote(text, icon: icon, color: fg, bg: bg);
  }

  // ---------------------------------------------------------------- form
  Widget _form() {
    final trades = _list('trades');
    final areas = _list('areas').where((a) => a['city'] == _city).toList();
    final proActive = _profile?['pro_active'] == true;
    const maxPhotos = 6;
    return ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 120), children: [
      const InfoNote('Do not write phone numbers on the page. Customers reach you through Mere Points.', icon: Icons.lock_outline),
      const SizedBox(height: 12),
      TextField(controller: _name, textCapitalization: TextCapitalization.words, maxLength: 80, decoration: const InputDecoration(labelText: 'Name shown on the page', hintText: 'e.g. Ramesh Kumar or Ramesh Paint Works')),
      DropdownButtonFormField<String>(
        initialValue: _city,
        decoration: const InputDecoration(labelText: 'City'),
        items: [for (final c in _list('cities')) DropdownMenuItem(value: '${c['slug']}', child: Text('${c['name']}'))],
        onChanged: (v) => setState(() {
          _city = v;
          _areaIds.clear();
        }),
      ),
      const SizedBox(height: 12),
      DropdownButtonFormField<String>(
        initialValue: _trade,
        decoration: const InputDecoration(labelText: 'Main work'),
        items: [for (final t in trades) DropdownMenuItem(value: '${t['slug']}', child: Text('${t['singular']}'))],
        onChanged: (v) => setState(() {
          _trade = v;
          _moreTrades.remove(v);
        }),
      ),
      const SectionTitle('Also do (up to 2)'),
      ChoiceChips<String>(
        multi: true,
        options: {for (final t in trades) if (t['slug'] != _trade) '${t['slug']}': '${t['singular']}'},
        selected: _moreTrades.toSet(),
        onTap: (s) => setState(() {
          if (_moreTrades.contains(s)) {
            _moreTrades.remove(s);
          } else if (_moreTrades.length < 2) {
            _moreTrades.add(s);
          }
        }),
      ),
      if (areas.isNotEmpty) ...[
        const SectionTitle('Areas you work in (up to 15)'),
        ChoiceChips<int>(
          multi: true,
          options: {for (final a in areas) asNum(a['id']).toInt(): '${a['name']}'},
          selected: _areaIds.toSet(),
          onTap: (id) => setState(() {
            if (_areaIds.contains(id)) {
              _areaIds.remove(id);
            } else if (_areaIds.length < 15) {
              _areaIds.add(id);
            }
          }),
        ),
      ],
      const SizedBox(height: 12),
      Row(children: [
        Expanded(child: TextField(controller: _years, keyboardType: TextInputType.number, inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(2)], decoration: const InputDecoration(labelText: 'Years of experience'))),
        const SizedBox(width: 12),
        Expanded(child: TextField(controller: _rate, maxLength: 60, decoration: const InputDecoration(labelText: 'Starting rate', hintText: '₹15 per sq ft', counterText: ''))),
      ]),
      const SizedBox(height: 12),
      TextField(controller: _about, maxLines: 5, maxLength: 1500, decoration: const InputDecoration(labelText: 'About your work', hintText: 'What work you do, what kind of sites, brands you use, your team…', alignLabelWithHint: true)),
      SectionTitle('Work you do', trailing: TextButton(
        onPressed: _tasks.length >= 20 ? null : () => setState(() => _tasks.add((name: TextEditingController(), price: TextEditingController()))),
        child: const Text('+ Add'),
      )),
      if (!proActive) const InfoNote('The free page shows 3 kinds of work, 2 photos and no prices. Pro shows everything.'),
      for (final t in _tasks)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Row(children: [
            Expanded(flex: 3, child: TextField(controller: t.name, maxLength: 80, decoration: const InputDecoration(hintText: 'e.g. Wall putty & paint', counterText: ''))),
            const SizedBox(width: 8),
            Expanded(flex: 2, child: TextField(controller: t.price, maxLength: 60, decoration: const InputDecoration(hintText: 'Price (optional)', counterText: ''))),
            IconButton(
              icon: const Icon(Icons.close),
              onPressed: () => setState(() {
                _tasks.remove(t);
                t.name.dispose();
                t.price.dispose();
              }),
            ),
          ]),
        ),
      SectionTitle('Photos of your work (${_photos.length}/$maxPhotos)'),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final ph in _photos)
          Stack(children: [
            ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.network('${ph['url']}', width: 96, height: 96, fit: BoxFit.cover)),
            Positioned(
              right: 0,
              top: 0,
              child: InkWell(onTap: () => setState(() => _photos.remove(ph)), child: const CircleAvatar(radius: 12, backgroundColor: Colors.white, child: Icon(Icons.close, size: 16))),
            ),
          ]),
        if (_photos.length < maxPhotos)
          InkWell(
            onTap: _uploading ? null : _addPhoto,
            child: Container(
              width: 96,
              height: 96,
              decoration: BoxDecoration(border: Border.all(color: VP.line), borderRadius: BorderRadius.circular(10)),
              child: Center(child: _uploading ? const CircularProgressIndicator() : const Icon(Icons.add_a_photo_outlined, color: VP.muted)),
            ),
          ),
      ]),
      const SizedBox(height: 20),
      BusyButton(label: _profile == null ? 'Send for approval' : 'Save changes', onPressed: _save),
      TextButton(onPressed: () => setState(() => _editing = false), child: const Text('Cancel')),
    ]);
  }
}
