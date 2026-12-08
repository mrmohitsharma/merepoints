/**
 * Words on the public shop pages, in English and Hindi, and the text built from the shop data
 * (counts, areas, brands, services). Nothing here is AI-written: every sentence is a template filled
 * with real numbers and names, so each page says something specific about its own shops.
 * Hand-written text from Super Admin (page intro, FAQ, shop bio) always comes first.
 */
import { type Lang, type Library, type SeoListing, type PageText, verifiedCount } from './seo-data';

export const T = {
  en: {
    home: 'Home', explore: 'All cities', shops: 'shops', shop: 'shop', areas: 'Areas', brands: 'Brands', categories: 'Categories',
    services: 'Services', hours: 'Opening hours', address: 'Address', directions: 'Get directions', seeOnGoogle: 'See on Google Maps',
    call: 'Call shop', callMp: 'Call Mere Points to reach this shop', claimTitle: 'Is this your shop?',
    claimBody: 'Claim this page for free: add photos and offers, and reward your carpenters, painters and contractors with Mere Points.',
    claimCta: 'Claim this shop', onMp: 'On Mere Points', earn: (p: string) => `Site Experts earn ${p} back in points on every bill here.`,
    earnShort: (p: string) => `Earn ${p} points`, members: (n: number) => `${n} Site Experts collect points here`,
    reviews: 'Reviews from verified buyers', verified: 'Verified buyer', noReviews: 'No reviews yet.', since: (y: number) => `Since ${y}`,
    nearby: 'Shops nearby', moreIn: (x: string) => `More in ${x}`, faq: 'Questions people ask', allShopsIn: (x: string) => `All shops in ${x}`,
    brandDealers: (b: string, c: string) => `${b} dealers in ${c}`, shopsIn: (x: string) => `Building material shops in ${x}`,
    catIn: (cat: string, place: string) => `${cat} in ${place}`, popularAreas: 'Popular areas', popularBrands: 'Brands available',
    byCategory: 'Shops by category', updated: 'Updated', viewShop: 'View shop', langSwitch: 'हिंदी में देखें', joinTitle: 'Earn on every bill',
    joinBody: 'Carpenters, painters, contractors and other Site Experts earn points at Mere Points shops and redeem them for cash or gifts.',
    joinCta: 'How Mere Points works', ratingOnGoogle: 'on Google', pincode: 'PIN',
  },
  hi: {
    home: 'होम', explore: 'दुकानों की सूची', shops: 'दुकानें', shop: 'दुकान', areas: 'इलाके', brands: 'ब्रांड', categories: 'श्रेणियाँ',
    services: 'सुविधाएँ', hours: 'खुलने का समय', address: 'पता', directions: 'रास्ता देखें', seeOnGoogle: 'Google Maps पर देखें',
    call: 'दुकान पर कॉल करें', callMp: 'इस दुकान से बात करने के लिए Mere Points को कॉल करें', claimTitle: 'क्या यह आपकी दुकान है?',
    claimBody: 'यह पेज मुफ़्त में अपने नाम करें: फ़ोटो और ऑफ़र जोड़ें, और अपने कारपेंटर, पेंटर और ठेकेदारों को Mere Points से इनाम दें।',
    claimCta: 'यह दुकान मेरी है', onMp: 'Mere Points पर', earn: (p: string) => `यहाँ हर बिल पर साइट एक्सपर्ट्स को ${p} पॉइंट्स वापस मिलते हैं।`,
    earnShort: (p: string) => `${p} पॉइंट्स पाएँ`, members: (n: number) => `${n} साइट एक्सपर्ट्स यहाँ पॉइंट्स कमाते हैं`,
    reviews: 'असली खरीदारों के रिव्यू', verified: 'सत्यापित खरीदार', noReviews: 'अभी कोई रिव्यू नहीं।', since: (y: number) => `${y} से`,
    nearby: 'आस-पास की दुकानें', moreIn: (x: string) => `${x} में और`, faq: 'अक्सर पूछे जाने वाले सवाल', allShopsIn: (x: string) => `${x} की सभी दुकानें`,
    brandDealers: (b: string, c: string) => `${c} में ${b} के डीलर`, shopsIn: (x: string) => `${x} में बिल्डिंग मटेरियल की दुकानें`,
    catIn: (cat: string, place: string) => `${place} में ${cat}`, popularAreas: 'मुख्य इलाके', popularBrands: 'मिलने वाले ब्रांड',
    byCategory: 'श्रेणी के अनुसार दुकानें', updated: 'अपडेट', viewShop: 'दुकान देखें', langSwitch: 'View in English', joinTitle: 'हर बिल पर कमाएँ',
    joinBody: 'कारपेंटर, पेंटर, ठेकेदार और दूसरे साइट एक्सपर्ट्स Mere Points वाली दुकानों पर पॉइंट्स कमाते हैं और उन्हें कैश या गिफ़्ट में बदलते हैं।',
    joinCta: 'Mere Points कैसे काम करता है', ratingOnGoogle: 'Google पर', pincode: 'पिन',
  },
};

const fmt = (lang: Lang, n: number) => n.toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN');
export const join = (lang: Lang, xs: string[]) =>
  xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${lang === 'hi' ? 'और' : 'and'} ${xs[xs.length - 1]}`;
export const pct = (m: SeoListing['member']) =>
  !m || m.rewardPercentMin == null ? '' : m.rewardPercentMin === m.rewardPercentMax ? `${m.rewardPercentMin}%` : `${m.rewardPercentMin}–${m.rewardPercentMax}%`;

/** "Plywood shops" in the page language, from a category code. */
export const catLabel = (L: Library, lang: Lang, code: string) => {
  const c = L.catByCode(code);
  return !c ? code : lang === 'hi' ? c.labelHi : c.label;
};
export const catName = (L: Library, lang: Lang, code: string) => {
  const c = L.catByCode(code);
  return !c ? code : lang === 'hi' ? c.nameHi : c.name;
};
export const areaName = (L: Library, lang: Lang, city: string, area: string | null) => {
  const a = area ? L.area(city, area) : null;
  return a ? (lang === 'hi' ? a.nameHi : a.name) : '';
};
export const cityName = (L: Library, lang: Lang, city: string) => {
  const c = L.city(city);
  return c ? (lang === 'hi' ? c.nameHi : c.name) : city;
};
export const serviceName = (L: Library, lang: Lang, k: string) => L.d.services[k]?.[lang] ?? k;
export const brandName = (L: Library, slug: string) => L.brand(slug)?.name ?? slug;

/**
 * Opening paragraphs for a page that lists shops (city, city × category, area, area × category, brand),
 * built from those shops: how many, where, which brands, which services, how many reward Site Experts.
 */
/** `narrow`: a shop-type or brand page. Its sentences name the subject, and lines the city page already has are left out. */
export function listIntro(L: Library, lang: Lang, o: { city: string; list: SeoListing[]; what: string; place: string; area?: string; code?: string; narrow?: boolean }): string[] {
  const { list } = o;
  const n = list.length;
  const out: string[] = [];
  const areas = o.area ? [] : L.areasOf(o.city, list).slice(0, 5).map(({ a, n: k }) => `${lang === 'hi' ? a.nameHi : a.name} (${fmt(lang, k)})`);
  const brands = L.brandsOf(list).slice(0, 6).map(({ b }) => b.name);
  const services = L.servicesOf(list).slice(0, 3).map(({ k, n: m }) => ({ s: serviceName(L, lang, k), m }));
  const members = list.filter((l) => l.member);
  const what = o.what.toLowerCase();
  if (lang === 'hi') {
    out.push(`${o.place} में ${fmt(lang, n)} ${o.what} की जानकारी यहाँ है: पता, नक्शा, खुलने का समय, मिलने वाले ब्रांड और सुविधाएँ।` +
      (areas.length ? ` ये दुकानें ${join(lang, areas)} जैसे इलाकों में हैं।` : ''));
    if (brands.length) out.push(`${o.narrow ? `${o.place} की ${o.what} पर` : 'इन दुकानों पर'} ${join(lang, brands)} जैसे ब्रांड मिलते हैं।`);
    if (services.length) out.push(services.map(({ s, m }) => `${fmt(lang, m)} दुकानों में ${s}`).join(', ') + ' की सुविधा है।');
    if (members.length && !o.narrow) out.push(`${fmt(lang, members.length)} दुकानें Mere Points पर हैं: वहाँ हर बिल पर कारपेंटर, पेंटर और ठेकेदारों को पॉइंट्स मिलते हैं, जिन्हें कैश या गिफ़्ट में बदला जा सकता है।`);
  } else {
    out.push(`Find ${fmt(lang, n)} ${what} in ${o.place} with address, map, opening hours, brands in stock and services.` +
      (areas.length ? ` Most are in ${join(lang, areas)}.` : ''));
    if (brands.length) out.push(`${o.narrow ? `Brands at these ${what} include` : 'Brands you can buy here include'} ${join(lang, brands)}.`);
    if (services.length) out.push(`${o.narrow ? `Among the ${what} here, ` : ''}${join(lang, services.map(({ s, m }) => `${fmt(lang, m)} offer ${/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1)}`))}.`);
    if (members.length && !o.narrow) out.push(`${fmt(lang, members.length)} of these shops are on Mere Points: carpenters, painters and contractors earn points on every bill and redeem them for cash or gifts.`);
  }
  return out;
}

/** Two factual sentences shown right under the heading, so search and AI engines can quote them. */
export function directAnswer(L: Library, lang: Lang, o: { city: string; list: SeoListing[]; what: string; place: string }) {
  const n = o.list.length, v = verifiedCount(o.list);
  const what = o.what.toLowerCase();
  if (lang === 'hi') {
    return n ? `${o.place} में Mere Points पर ${fmt(lang, n)} ${o.what} सूचीबद्ध हैं, जिनमें ${fmt(lang, v)} सत्यापित हैं। हर दुकान का पता, खुलने का समय और ब्रांड नीचे देखें।`
      : `${o.place} में ${o.what} अभी सूचीबद्ध नहीं हैं। अपनी दुकान जोड़ने के लिए रजिस्टर करें।`;
  }
  if (!n) return `No ${what} are listed in ${o.place} on Mere Points yet. Shop owners can list their shop free.`;
  const areas = L.areasOf(o.city, o.list).slice(0, 2).map(({ a }) => a.name);
  const brands = L.brandsOf(o.list).slice(0, 3).map(({ b }) => b.name);
  const wholesale = o.list.filter((l) => l.trade?.includes('wholesale')).length;
  return `Mere Points lists ${n} ${n === 1 ? what.replace(/shops\b/, 'shop') : what} in ${o.place}${v ? `, ${v} of them verified` : ''}${areas.length ? `, including shops in ${join(lang, areas)}` : ''}. ` +
    (brands.length ? `Brands stocked include ${join(lang, brands)}` : 'Each listing shows the full address and opening hours') +
    (wholesale ? `; ${wholesale} ${wholesale === 1 ? 'sells' : 'sell'} wholesale.` : '.');
}

/** FAQ built from the shops on the page. Admin-written questions come first. */
export function listFaq(L: Library, lang: Lang, o: { city: string; list: SeoListing[]; what: string; place: string; area?: string; narrow?: boolean }, own?: PageText) {
  const faq: { q: string; a: string }[] = (own?.faq ?? []).map((f) => ({ q: lang === 'hi' ? f.qHi || f.q : f.q, a: lang === 'hi' ? f.aHi || f.a : f.a }));
  const { list } = o;
  const what = o.what.toLowerCase();
  const areas = o.area ? [] : L.areasOf(o.city, list).slice(0, 6).map(({ a }) => (lang === 'hi' ? a.nameHi : a.name));
  const brands = L.brandsOf(list).slice(0, 8).map(({ b }) => b.name);
  const delivery = list.filter((l) => l.services.includes('home_delivery')).length;
  const credit = list.filter((l) => l.services.includes('credit')).length;
  const members = list.filter((l) => l.member).length;
  if (lang === 'hi') {
    if (areas.length) faq.push({ q: `${o.place} में ${o.what} कहाँ हैं?`, a: o.narrow ? `${o.place} में ${o.what} ज़्यादातर ${join(lang, areas)} में हैं।` : `सबसे ज़्यादा दुकानें ${join(lang, areas)} में हैं। हर दुकान के पेज पर पता और नक्शा है।` });
    if (brands.length) faq.push({ q: `${o.place} की ${o.what} पर कौन से ब्रांड मिलते हैं?`, a: o.narrow ? `${o.place} की ${o.what} पर ${join(lang, brands)} मिलते हैं।` : `${join(lang, brands)}। हर दुकान के पेज पर उसके ब्रांड लिखे हैं।` });
    if (delivery) faq.push({ q: 'क्या दुकानें साइट पर डिलीवरी देती हैं?', a: `हाँ, यहाँ की ${fmt(lang, delivery)} दुकानें घर या साइट पर डिलीवरी करती हैं।` });
    if (credit) faq.push({ q: 'क्या नियमित ग्राहकों को उधार मिलता है?', a: `${fmt(lang, credit)} दुकानें नियमित ग्राहकों और ठेकेदारों को उधार देती हैं। शर्तें दुकान से पूछें।` });
    if (!o.narrow) faq.push({ q: 'कारपेंटर और पेंटर यहाँ खरीदारी पर इनाम कैसे पा सकते हैं?', a: members
      ? `${fmt(lang, members)} दुकानें Mere Points पर हैं। Mere Points ऐप में मुफ़्त रजिस्टर करें, बिल पर अपना QR दिखाएँ और पॉइंट्स कमाएँ। पॉइंट्स दुकान से कैश या गिफ़्ट में बदलें।`
      : 'Mere Points ऐप में मुफ़्त रजिस्टर करें और अपनी दुकान को Mere Points से जुड़ने के लिए कहें। फिर हर बिल पर पॉइंट्स मिलेंगे।' });
  } else {
    if (areas.length) faq.push({ q: `Where are the ${what} in ${o.place}?`, a: o.narrow ? `Most ${what} listed on Mere Points in ${o.place} are in ${join(lang, areas)}.` : `Most are in ${join(lang, areas)}. Each shop page has the full address and a map.` });
    if (brands.length) faq.push({ q: `Which brands do ${what} in ${o.place} stock?`, a: o.narrow ? `The ${what} listed here stock ${join(lang, brands)}.` : `${join(lang, brands)}. Each shop page lists the brands that shop keeps.` });
    const these = o.narrow ? `${what} in ${o.place}` : 'these shops';
    if (delivery) faq.push({ q: `Do ${these} deliver to site?`, a: `Yes, ${fmt(lang, delivery)} of them deliver to your home or site.` });
    const wholesale = list.filter((l) => l.trade?.includes('wholesale')).length;
    const gst = list.filter((l) => l.services.includes('gst_bill')).length;
    const timed = list.filter((l) => l.hours).length;
    if (wholesale) faq.push({ q: `Can I buy wholesale in ${o.place}?`, a: `Yes, ${wholesale} of the listed shops sell wholesale. Use the Wholesale filter and WhatsApp the shop for bulk rates.` });
    if (gst) faq.push({ q: `Do ${these} give a GST invoice?`, a: `${gst} of the listed shops say they give a GST bill. Confirm with the shop before you buy.` });
    if (timed && !o.narrow) faq.push({ q: 'What are the shop timings?', a: `Timings differ by shop. ${timed} of the listed shops show their opening hours on their card; send a WhatsApp before visiting on holidays.` });
    if (credit) faq.push({ q: 'Do they give credit to regular buyers?', a: `${fmt(lang, credit)} shops give credit to regular buyers and contractors. Ask the shop for its terms.` });
    if (!o.narrow) faq.push({ q: 'How can carpenters and painters earn rewards when they buy here?', a: members
      ? `${fmt(lang, members)} of these shops are on Mere Points. Register free in the Mere Points app, show your QR at billing and earn points; redeem them at the shop for cash or gifts.`
      : 'Register free in the Mere Points app and ask your shop to join Mere Points. You then earn points on every bill.' });
  }
  const written = own?.faq?.length ?? 0;
  return list.length ? faq.slice(0, written + 5) : faq.slice(0, written);
}

/** One-paragraph summary of a shop from its data, shown when the shop has no bio yet (and as meta description). */
export function shopSummary(L: Library, lang: Lang, l: SeoListing) {
  const area = areaName(L, lang, l.city, l.area);
  const city = cityName(L, lang, l.city);
  const place = area ? `${area}, ${city}` : city;
  const cats = l.categories.map((c) => catName(L, lang, c));
  const brands = l.brands.slice(0, 5).map((b) => brandName(L, b));
  const svc = l.services.slice(0, 3).map((s) => { const x = serviceName(L, lang, s); return /^[A-Z]{2}/.test(x) ? x : x.charAt(0).toLowerCase() + x.slice(1); });
  if (lang === 'hi') {
    return `${pickName(lang, l)} ${place} में ${join(lang, cats)} की दुकान है।` +
      (brands.length ? ` यहाँ ${join(lang, brands)} मिलते हैं।` : '') +
      (svc.length ? ` सुविधाएँ: ${svc.join(', ')}।` : '') +
      (l.member ? ` Mere Points पर है: हर बिल पर ${pct(l.member)} पॉइंट्स।` : '');
  }
  return `${l.name} is a ${join(lang, cats.map((c) => c.toLowerCase()))} shop in ${place}.` +
    (brands.length ? ` Brands: ${join(lang, brands)}.` : '') +
    (svc.length ? ` Offers ${join(lang, svc)}.` : '') +
    (l.member ? ` On Mere Points: earn ${pct(l.member)} back in points on every bill.` : '');
}
const pickName = (lang: Lang, l: SeoListing) => (lang === 'hi' ? l.nameHi || l.name : l.name);

export const clip = (s: string, n = 158) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);

// ---------------------------------------------------------------- city pages: the shop types people search for
/** Category codes city pages lead with, in this order. The title names the first three. */
export const TOP_CATS = ['hardware', 'paints', 'furniture', 'plywood', 'sanitary'] as const;
const KW: Record<Lang, Record<(typeof TOP_CATS)[number], string>> = {
  en: { hardware: 'Hardware', paints: 'Paint', furniture: 'Furniture', plywood: 'Plywood', sanitary: 'Sanitary Ware' },
  hi: { hardware: 'हार्डवेयर', paints: 'पेंट', furniture: 'फ़र्नीचर', plywood: 'प्लाइवुड', sanitary: 'सैनिटरी' },
};
/** "Hardware" / "हार्डवेयर": the word people type before "shop". */
export const keyword = (lang: Lang, code: (typeof TOP_CATS)[number]) => KW[lang][code];
/** "Hardware Shops" / "हार्डवेयर की दुकानें" */
export const keywordShops = (lang: Lang, code: (typeof TOP_CATS)[number]) => (lang === 'hi' ? `${KW.hi[code]} की दुकानें` : `${KW.en[code]} Shops`);
/** "Hardware Shops in Ajmer" / "अजमेर में हार्डवेयर की दुकानें" */
export const keywordIn = (lang: Lang, code: (typeof TOP_CATS)[number], place: string) =>
  lang === 'hi' ? `${place} में ${KW.hi[code]} की दुकानें` : `${KW.en[code]} Shops in ${place}`;

/** The five shop types with their shop lists in this city, including empty ones. */
export function topCats(L: Library, city: string) {
  return TOP_CATS.map((code) => ({ code, cat: L.catByCode(code), list: L.inCityCat(city, code) })).filter((x) => !!x.cat);
}
const listWords = (lang: Lang, xs: string[]) => join(lang, xs);

export function cityTitle(lang: Lang, place: string, n: number) {
  if (lang === 'hi') return `${place} में हार्डवेयर, पेंट और फ़र्नीचर की दुकानें${n ? ` – ${fmt(lang, n)} दुकानें, WhatsApp सहित` : ''}`;
  return `Hardware, Paint & Furniture Shops in ${place}${n ? ` – ${n} Shops with WhatsApp` : ''}`;
}
export function cityH1(lang: Lang, place: string) {
  return lang === 'hi' ? `${place} में हार्डवेयर, पेंट, फ़र्नीचर, प्लाइवुड और सैनिटरी की दुकानें`
    : `Hardware, Paint, Furniture, Plywood & Sanitary Ware Shops in ${place}`;
}
/** "16 hardware shops, 12 paint shops …", only the types that have shops. */
function topCounts(L: Library, lang: Lang, city: string) {
  return topCats(L, city).filter((x) => x.list.length).map(({ code, list }) => lang === 'hi'
    ? `${fmt(lang, list.length)} ${KW.hi[code]}`
    : `${list.length} ${KW.en[code].toLowerCase()} ${list.length === 1 ? 'shop' : 'shops'}`);
}
export function cityAnswer(L: Library, lang: Lang, city: string, place: string, shops: SeoListing[]) {
  const counts = topCounts(L, lang, city);
  const areas = L.areasOf(city, shops).slice(0, 2).map(({ a }) => (lang === 'hi' ? a.nameHi : a.name));
  if (lang === 'hi') {
    if (!shops.length) return `${place} में अभी दुकानें सूचीबद्ध नहीं हैं। अपनी दुकान मुफ़्त में जोड़ें।`;
    return `${place} में Mere Points पर ${fmt(lang, shops.length)} दुकानें हैं${counts.length ? `, जिनमें ${listWords(lang, counts)} की दुकानें शामिल हैं` : ''}${areas.length ? `, ज़्यादातर ${listWords(lang, areas)} में` : ''}। हर दुकान का पता, खुलने का समय और ब्रांड नीचे देखें, और WhatsApp पर सीधे पूछें।`;
  }
  if (!shops.length) return `No shops are listed in ${place} on Mere Points yet. Shop owners can list their shop free.`;
  return `Mere Points lists ${shops.length} ${shops.length === 1 ? 'shop' : 'shops'} in ${place}${counts.length ? `, including ${listWords(lang, counts)}` : ''}${areas.length ? `, mostly in ${listWords(lang, areas)}` : ''}. Each card shows the address, opening hours and brands, with a WhatsApp button to ask the shop.`;
}
export function cityDescription(L: Library, lang: Lang, city: string, place: string, n: number) {
  const counts = topCounts(L, lang, city);
  if (lang === 'hi') return n ? `${place} में ${fmt(lang, n)} दुकानें${counts.length ? `: ${listWords(lang, counts)} की दुकानें` : ''}। पता, ब्रांड और समय देखें, फिर WhatsApp करें।`
    : `${place} में हार्डवेयर, पेंट, फ़र्नीचर, प्लाइवुड और सैनिटरी की दुकानें खोजें, या अपनी दुकान मुफ़्त में जोड़ें।`;
  // Short form ("15 hardware, 12 paint … shops") so the whole line fits in a search result.
  const short = topCats(L, city).filter((x) => x.list.length).map(({ code, list }) => `${list.length} ${KW.en[code].toLowerCase()}`);
  return n ? `${n} shops in ${place}${short.length ? `: ${listWords(lang, short)} shops` : ''}. See address, brands and hours, then WhatsApp.`
    : `Find hardware, paint, furniture, plywood and sanitary ware shops in ${place} on Mere Points, or list your shop free.`;
}
/** One question per shop type that has shops: "Where can I find a hardware shop in Ajmer?" */
export function keywordFaq(L: Library, lang: Lang, city: string, place: string) {
  return topCats(L, city).filter((x) => x.list.length).map(({ code, list }) => {
    const n = list.length, kw = KW[lang][code];
    const areas = L.areasOf(city, list).slice(0, 3).map(({ a }) => (lang === 'hi' ? a.nameHi : a.name));
    const brands = L.brandsOf(list).slice(0, 3).map(({ b }) => b.name);
    if (lang === 'hi') return {
      q: `${place} में ${kw} की दुकान कहाँ मिलेगी?`,
      a: `${place} में Mere Points पर ${fmt(lang, n)} ${kw} की ${n === 1 ? 'दुकान है' : 'दुकानें हैं'}${areas.length ? `, ज़्यादातर ${join(lang, areas)} में` : ''}।${brands.length ? ` यहाँ ${join(lang, brands)} जैसे ब्रांड मिलते हैं।` : ''} पूरी सूची, पता और WhatsApp "${keywordIn(lang, code, place)}" पेज पर है।`,
    };
    const w = kw.toLowerCase();
    return {
      q: `Where can I find a ${w} shop in ${place}?`,
      a: `Mere Points lists ${n} ${w} ${n === 1 ? 'shop' : 'shops'} in ${place}${areas.length ? `, mostly in ${join(lang, areas)}` : ''}.${brands.length ? ` Brands stocked include ${join(lang, brands)}.` : ''} The full list with address and WhatsApp is on the "${keywordIn(lang, code, place)}" page.`,
    };
  });
}

/** One line under each shop-type heading: "15 hardware shops in Ajmer, mostly in Naya Bazar and Kaisarganj. Brands: …" */
export function keywordLine(L: Library, lang: Lang, city: string, place: string, code: (typeof TOP_CATS)[number], list: SeoListing[]) {
  const n = list.length, kw = KW[lang][code];
  const areas = L.areasOf(city, list).slice(0, 2).map(({ a }) => (lang === 'hi' ? a.nameHi : a.name));
  const brands = L.brandsOf(list).slice(0, 3).map(({ b }) => b.name);
  if (lang === 'hi') return `${place} में ${fmt(lang, n)} ${kw} की ${n === 1 ? 'दुकान' : 'दुकानें'}${areas.length ? `, ज़्यादातर ${join(lang, areas)} में` : ''}।${brands.length ? ` ब्रांड: ${join(lang, brands)}।` : ''} हर ${kw} की दुकान पर WhatsApp से स्टॉक और भाव पूछें।`;
  const w = kw.toLowerCase();
  return `${n} ${w} ${n === 1 ? 'shop' : 'shops'} in ${place}${areas.length ? `, mostly in ${join(lang, areas)}` : ''}.${brands.length ? ` Brands: ${join(lang, brands)}.` : ''} Ask any ${w} shop about stock and rates on WhatsApp.`;
}
