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
    `> Directory of building-material and home-improvement shops in Indian cities (hardware, paint, plywood and laminates, cement, steel, plumbing, sanitary, glass)${L.ratesOn ? ', with indicative monthly material rates' : ''}. Mere Points is also a loyalty app for these shops and the carpenters, painters and contractors who buy from them.`,
    '',
    '## How the data works',
    '- "Verified" means Mere Points staff checked the shop. Other listings are unverified.',
    ...(L.ratesOn ? ['- Prices are indicative ranges with a date and source, not offers. Confirm with the dealer.'] : []),
    `- Method: ${SITE}/methodology/`,
    '',
    '## URL patterns',
    '- City: /{city}/',
    '- Category: /{city}/{category}-shops/',
    '- Brand dealers: /{city}/{brand}-dealers/',
    ...(L.ratesOn ? [`- Rates: ${MATERIALS.map((m) => `/{city}/${m.seg}/`).join(', ')}`] : []),
    '- Wholesale: /{city}/wholesale-markets/, /{city}/wholesale-{category}-market/, /{state}/wholesale-{category}-dealers/',
    '- JSON: /api/public/v1/{city}/{category}-shops.json',
    '',
    '## City hubs',
    ...L.cityPages().map((c) => { const list = L.inCity(c.slug); return `- [${c.name}, ${c.state}](${SITE}${urls.city('en', c.slug)}): ${list.length} shops, ${verifiedCount(list)} verified`; }),
    '',
    ...(L.ratesOn ? ['## Rate guides'] : []),
    ...L.ratePages().filter((x) => L.ratesFresh(x.city, x.key)).map((x) => `- [${MATERIALS.find((m) => m.key === x.key)!.name} prices in ${L.city(x.city)!.name}](${SITE}${urls.rate(x.city, x.seg)}): updated ${L.ratesFor(x.city, x.key)[0].date}`),
    '',
    '## Category pages',
    ...L.cityCatPages().filter((x) => !thin(L.inCityCat(x.city, x.code))).map((x) => `- [${L.catBySlug(x.cat)!.label} in ${L.city(x.city)!.name}](${SITE}${urls.cityCat('en', x.city, x.cat)}): [JSON](${SITE}/api/public/v1/${x.city}/${x.cat}.json)`),
    '',
    '## More',
    `- [Sitemap](${SITE}/sitemap-index.xml)`,
    `- [Full listing text](${SITE}/llms-full.txt)`,
    `- [List your shop](${SITE}/get-started/)`,
  ];
  if (full) {
    out.push('', '## Shops');
    for (const l of L.d.listings) {
      out.push('', `### ${clean(l.name)}${l.verified ? ' (verified)' : ''}`, `- Page: ${SITE}${urls.shop('en', l.city, l.slug)}`,
        `- Address: ${clean([l.address, l.landmark, L.city(l.city)?.name, l.pincode].filter(Boolean).join(', '))}`,
        `- Categories: ${l.categories.map((c) => L.catByCode(c)?.name ?? c).join(', ')}`,
        ...(l.brands.length ? [`- Brands: ${l.brands.map((b) => L.brand(b)?.name ?? b).join(', ')}`] : []),
        ...(l.trade?.length ? [`- Sells: ${l.trade.join(', ')}`] : []),
        ...(l.hours ? [`- Hours: ${clean(l.hours)}`] : []),
        ...(l.phone ? [`- Phone: +${l.phone}`] : []));
    }
    if (L.ratesOn) out.push('', '## Rates');
    for (const r of L.d.rates ?? []) out.push(`- ${r.city} · ${r.material} · ${clean(r.brand)} ${clean(r.spec)}: INR ${r.min}-${r.max} ${clean(r.unit)} (as of ${r.date})`);
  }
  return md(out.join('\n') + '\n');
}
