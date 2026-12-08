/** /llms.txt and /llms-full.txt: the site explained in plain Markdown for AI assistants. */
import { SITE, lib, thin, urls, verifiedCount } from './seo-data';
import { MATERIALS } from './seo-nav';

const md = (s: string) => new Response(s, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
const clean = (s: string) => s.replace(/[\r\n|[\]]+/g, ' ').trim();

export async function llms(full: boolean) {
  const L = await lib();
  const out = [
    '# Mere Points',
    '',
    `> Directory of building-material and home-improvement shops in Indian cities (hardware, paint, plywood and laminates, cement, steel, plumbing, sanitary, glass)${L.ratesOn ? ', with indicative monthly material rates' : ''}. It also lists local tradespeople (painters, carpenters, plumbers, electricians and others) by city. Mere Points is also a loyalty app for these shops and the carpenters, painters and contractors who buy from them.`,
    '',
    '## How the data works',
    '- "Verified" means Mere Points staff checked the shop. Other listings are unverified.',
    ...(L.ratesOn ? ['- Prices are indicative ranges with a date and source, not offers. Confirm with the dealer.'] : []),
    '- Tradespeople are reached only through Mere Points (+91 9664403568) or the form on their profile; their own numbers are not published. "Promoted" marks a profile on the paid Pro plan and is separate from "Verified".',
    `- Method: ${SITE}/methodology/`,
    '',
    '## URL patterns',
    '- City: /{city}/',
    '- Category: /{city}/{category}-shops/',
    '- Brand dealers: /{city}/{brand}-dealers/',
    '- Shop: /{city}/{category}-shops/{shop}/',
    '- Tradespeople: /{city}/{trade}/ and /{city}/{trade}/{person}/',
    ...(L.ratesOn ? [`- Rates: ${MATERIALS.map((m) => `/{city}/${m.seg}/`).join(', ')}`] : []),
    '- Wholesale: /{city}/wholesale-markets/, /{city}/wholesale-{category}-market/, /{state}/wholesale-{category}-dealers/',
    '- JSON: /api/public/v1/{city}/{category}-shops.json',
    '',
    '## City hubs',
    `- [All cities by state](${SITE}/cities/)`,
    ...L.states().filter((s) => s.hasPage).map((s) => `- [${s.name}](${SITE}${urls.state(s.slug)}): ${s.cities.length} ${s.cities.length === 1 ? 'city' : 'cities'}`),
    ...L.cityPages().map((c) => { const list = L.inCity(c.slug); return `- [${c.name}, ${c.state}](${SITE}${urls.city('en', c.slug)}): ${list.length} shops, ${verifiedCount(list)} verified`; }),
    '',
    ...(L.ratesOn ? ['## Rate guides'] : []),
    ...L.ratePages().filter((x) => L.ratesFresh(x.city, x.key)).map((x) => `- [${MATERIALS.find((m) => m.key === x.key)!.name} prices in ${L.city(x.city)!.name}](${SITE}${urls.rate(x.city, x.seg)}): updated ${L.ratesFor(x.city, x.key)[0].date}`),
    '',
    '## Category pages',
    ...L.cityCatPages().filter((x) => !thin(L.inCityCat(x.city, x.code))).map((x) => `- [${L.catBySlug(x.cat)!.label} in ${L.city(x.city)!.name}](${SITE}${urls.cityCat('en', x.city, x.cat)}): [JSON](${SITE}/api/public/v1/${x.city}/${x.cat}.json)`),
    '',
    ...(L.tradePages().some((x) => L.tradeIndexable(x.city, x.trade)) ? ['## Hire local contractors', ...L.tradePages().filter((x) => L.tradeIndexable(x.city, x.trade)).map((x) => `- [${L.tradeBySlug(x.trade)!.name} in ${L.city(x.city)!.name}](${SITE}${urls.trade(x.city, x.trade)}): ${L.prosIn(x.city, x.trade).filter((p) => p.verified).length} verified`), ''] : []),
    '## More',
    `- [Sitemap](${SITE}/sitemap-index.xml)`,
    `- [Full listing text](${SITE}/llms-full.txt)`,
    `- [List your shop](${SITE}/get-started/)`,
    `- [List yourself as a shop or a contractor](${SITE}/list-free/)`,
  ];
  if (full) {
    const checked = L.pros.filter((p) => L.proIndexable(p));
    if (checked.length) out.push('', '## Verified contractors');
    for (const p of checked) {
      out.push('', `### ${clean(p.name)}`, `- Page: ${SITE}${L.proPath(p)}`, `- Trade: ${L.tradeBySlug(p.trade)?.singular ?? p.trade}, ${L.city(p.city)?.name}`,
        ...(p.experienceYears ? [`- Experience: ${p.experienceYears} years`] : []),
        ...(p.tasks.length ? [`- Jobs: ${clean(p.tasks.map((t) => t.name).join(', '))}`] : []));
    }
    out.push('', '## Shops');
    for (const l of L.d.listings) {
      out.push('', `### ${clean(l.name)}${l.verified ? ' (verified)' : ''}`, `- Page: ${SITE}${L.shopPath('en', l)}`,
        `- Address: ${clean([l.address, l.landmark, L.city(l.city)?.name, l.pincode].filter(Boolean).join(', '))}`,
        `- Categories: ${l.categories.map((c) => L.catByCode(c)?.name ?? c).join(', ')}`,
        ...(l.brands.length ? [`- Brands: ${l.brands.map((b) => L.brand(b)?.name ?? b).join(', ')}`] : []),
        ...(l.trade?.length ? [`- Sells: ${l.trade.join(', ')}`] : []),
        ...(l.hours ? [`- Hours: ${clean(l.hours)}`] : []),
        ...(l.verified && l.phone ? [`- WhatsApp: +${l.phone}`] : []));
    }
    if (L.ratesOn) out.push('', '## Rates');
    for (const r of L.d.rates ?? []) out.push(`- ${r.city} · ${r.material} · ${clean(r.brand)} ${clean(r.spec)}: INR ${r.min}-${r.max} ${clean(r.unit)} (as of ${r.date})`);
  }
  return md(out.join('\n') + '\n');
}
