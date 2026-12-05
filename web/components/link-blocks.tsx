/** The two compact link blocks at the foot of every shop and contractor profile. */
import Link from 'next/link';

export type Block = { title: string; items: { label: string; href: string; sub?: string }[] };

export function LinkBlocks({ blocks }: { blocks: (Block | null)[] }) {
  const shown = blocks.filter((b): b is Block => !!b && b.items.length > 0);
  if (!shown.length) return null;
  return (
    <div className="mt-12 grid gap-4 md:grid-cols-2">
      {shown.map((b) => (
        <section key={b.title} className="rounded-2xl bg-white p-5 ring-1 ring-forest/10">
          <h2 className="text-lg font-bold text-soil">{b.title}</h2>
          <ul className="mt-2 divide-y divide-forest/10">
            {b.items.map((x) => (
              <li key={x.href} className="py-2">
                <Link href={x.href} className="font-semibold text-forest hover:underline">{x.label}</Link>
                {x.sub && <span className="ml-2 text-sm text-muted">{x.sub}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
