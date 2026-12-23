import { judge, type Candidate, type Verdict } from '../core/find';
import { remember, usable, type Memory } from '../core/remember';
import { describe, selectorsFor } from '../core/select';
import { t } from '../language';

export interface Step { does: 'select' | 'fill' | 'click' | 'text'; selector: string; value?: string }

/** What the robot does in the shop. */
export const steps = (): Step[] => [
  { does: 'select', selector: '#colour', value: t('Mustard', 'Mostarda') },
  { does: 'fill', selector: '#qty', value: '2' },
  { does: 'click', selector: '#add-to-cart' },
  { does: 'fill', selector: '#coupon', value: 'WOOL10' },
  { does: 'click', selector: '#apply-coupon' },
  { does: 'text', selector: '#cart-total' },
];

const KINDS: Record<string, string> = { button: 'botão', field: 'campo', list: 'menu', link: 'link' };
/** The library describes elements in English. */
const named = (element: Element) => describe(element).replace(/^\S+/, (kind) => t(kind, KINDS[kind] ?? 'texto'));

export interface Known { memory: Memory; says: string }

export type Outcome =
  | { state: 'fine'; element: Element }
  | { state: 'mended'; element: Element; fix: string; says: string; chance: number; now: Candidate; why: 'missing' | 'moved' }
  | { state: 'lost'; why: Exclude<Verdict, { use: 'here' | 'other' }>['why']; closest: { says: string; chance: number }[] };

export function learn(page: Document): Map<string, Known> {
  const known = new Map<string, Known>();
  for (const { selector } of steps()) {
    const element = page.querySelector(selector);
    if (element) known.set(selector, { memory: remember(element), says: named(element) });
  }
  return known;
}

/** The same decision that the Playwright robot makes, on the shop of this page. */
export function find(page: Document, selector: string, known: Known): Outcome {
  const found = page.querySelector(selector);
  const around = usable(page);
  const all = known.memory.kind === 'text' ? usable(page, ['text']) : around;
  if (found && !all.includes(found)) all.push(found);
  const verdict = judge(known.memory, all.map((element) => remember(element, around)), found ? all.indexOf(found) : -1, selector);
  if (verdict.use === 'here') return { state: 'fine', element: found! };
  if (verdict.use === 'none') return { state: 'lost', why: verdict.why, closest: verdict.closest.map(({ index, chance }) => ({ says: named(all[index]!), chance })) };
  const element = all[verdict.now.index]!;
  return { state: 'mended', element, fix: selectorsFor(element)[0]!, says: named(element), chance: verdict.chance, now: verdict.now, why: verdict.why };
}
