/** The test can't measure how much the name of a field says, because it hides the name. This counts it apart. */
import { readFileSync } from 'node:fs';
import { isGenerated } from '../src/core/words';
import type { Page, Pair } from './pages';

const pairs = JSON.parse(readFileSync('bench/cache/pairs.json', 'utf8')) as Pair[];
const single = (page: Page) => new Map(page.elements.filter(({ kind, field }) => kind === 'field' && field).filter(({ field }, _, all) => all.filter((other) => other.field === field).length === 1).map((memory) => [memory.field, memory]));
let both = 0; let same = 0; let kept = 0; let lost = 0;
for (const { site, old, now } of pairs) {
  const before = single(old);
  const after = single(now);
  for (const [field, memory] of before) {
    const other = after.get(field);
    if (!other) { lost++; continue; }
    kept++;
    console.log(site, field, `#${memory.id} "${memory.name}" -> #${other.id} "${other.name}"`);
    if (!memory.id || !other.id || isGenerated(memory.id)) continue;
    both++;
    if (memory.id === other.id) same++;
  }
}
console.log({ kept, lost, both, same });
