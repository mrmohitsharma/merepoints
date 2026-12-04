/** Fixed menu choices for the header and footer. No server code here: the header runs in the browser too. */
export const CORE_CATEGORIES = [
  { slug: 'hardware-shops', label: 'Hardware' },
  { slug: 'paint-shops', label: 'Paint' },
  { slug: 'plywood-shops', label: 'Plywood & Laminates' },
  { slug: 'cement-shops', label: 'Cement & Building Material' },
  { slug: 'plumbing-shops', label: 'Plumbing & Sanitary' },
  { slug: 'glass-shops', label: 'Glass' },
];

export type MaterialKey = 'cement' | 'plywood' | 'paint' | 'steel';
export const MATERIALS: { key: MaterialKey; seg: string; name: string; menu: string; cat: string }[] = [
  { key: 'cement', seg: 'cement-price-today', name: 'Cement', menu: 'Cement Price Today', cat: 'cement' },
  { key: 'plywood', seg: 'plywood-price-list', name: 'Plywood', menu: 'Plywood Price List', cat: 'plywood' },
  { key: 'paint', seg: 'paint-price-list', name: 'Paint', menu: 'Paint Price List', cat: 'paints' },
  { key: 'steel', seg: 'tmt-bar-price-today', name: 'Steel / TMT Bar', menu: 'Steel / TMT Bar Rates', cat: 'steel' },
];

export const TOP_BRANDS = [
  { slug: 'asian-paints', name: 'Asian Paints' }, { slug: 'berger', name: 'Berger' }, { slug: 'century-ply', name: 'CenturyPly' },
  { slug: 'greenply', name: 'Greenply' }, { slug: 'ultratech-cement', name: 'UltraTech' }, { slug: 'jaquar', name: 'Jaquar' },
  { slug: 'astral-pipes', name: 'Astral' },
];
