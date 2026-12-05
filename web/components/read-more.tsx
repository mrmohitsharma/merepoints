/**
 * Long page text: about the first 120 words show, the rest opens with "Read more". All of it is in the HTML.
 * Blank lines separate paragraphs; a line starting with "## " is a sub-heading.
 */
import { wordCount } from '@/lib/seo-data';

const SHOWN_WORDS = 120;
type Block = { heading: boolean; text: string };

function blocks(text: string): Block[] {
  return text.replace(/\r/g, '').replace(/^(#{2,}.*)$/gm, '\n$1\n').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean)
    .map((x) => ({ heading: x.startsWith('##'), text: x.replace(/^#+\s*/, '') }));
}

function split(all: Block[]): [Block[], Block[]] {
  const shown: Block[] = [], rest: Block[] = [];
  let n = 0;
  for (const b of all) {
    if (n >= SHOWN_WORDS) { rest.push(b); continue; }
    const w = wordCount(b.text);
    if (b.heading || n + w <= SHOWN_WORDS + 15) { shown.push(b); n += w; continue; }
    // Cut a long paragraph at the end of a sentence.
    const sentences = b.text.split(/(?<=[.!?।])\s+/);
    let i = 0;
    while (i < sentences.length && n < SHOWN_WORDS) n += wordCount(sentences[i++]);
    shown.push({ heading: false, text: sentences.slice(0, i).join(' ') });
    if (i < sentences.length) rest.push({ heading: false, text: sentences.slice(i).join(' ') });
  }
  return [shown, rest];
}

const render = (list: Block[]) => list.map((b, i) => (b.heading ? <h3 key={i} className="pt-2 text-lg font-bold text-soil">{b.text}</h3> : <p key={i}>{b.text}</p>));

export function ReadMore({ title, text }: { title: string; text: string }) {
  if (!text.trim()) return null;
  const [shown, rest] = split(blocks(text));
  return (
    <section className="mt-10 rounded-2xl bg-white p-5 ring-1 ring-forest/10 md:p-7">
      <h2 className="text-xl font-bold text-soil">{title}</h2>
      <div className="mt-3 space-y-3 text-[16px] leading-relaxed text-soil/80">{render(shown)}</div>
      {rest.length > 0 && (
        <details className="group mt-3">
          <summary className="cursor-pointer list-none font-bold text-forest underline"><span className="group-open:hidden">Read more</span><span className="hidden group-open:inline">Show less</span></summary>
          <div className="mt-3 space-y-3 text-[16px] leading-relaxed text-soil/80">{render(rest)}</div>
        </details>
      )}
    </section>
  );
}
