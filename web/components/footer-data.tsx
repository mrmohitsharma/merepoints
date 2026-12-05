'use client';

import { createContext, useContext, type ReactNode } from 'react';

type Link = { label: string; href: string };
export interface NavData { cities: { slug: string; name: string }[]; states: { slug: string; name: string; href: string }[]; searches: Link[]; rates: boolean; pros: Record<string, Link[]>; shops: Record<string, Link[]>; brands: Record<string, Link[]>; wholesale: string[] }

const Ctx = createContext<NavData>({ cities: [], states: [], searches: [], rates: false, pros: {}, shops: {}, brands: {}, wholesale: [] });
/** City links for the header and footer, filled in at build time by the root layout so they are in the HTML. */
export function NavDataProvider({ value, children }: { value: NavData; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useNavData = () => useContext(Ctx);
