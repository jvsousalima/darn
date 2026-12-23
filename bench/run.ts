/**
 * How often the robot is right on real sites that changed. Each site is answered with points
 * learned only from the other sites, so none of them helped with its own answers.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { GUESS, SURE, type Weights } from '../src/core/find';
import { answer, learn, questions, whole, type Question } from './model';
import type { Pair } from './pages';

if (!existsSync('bench/cache/pairs.json')) throw new Error('First: npx tsx bench/fetch.ts && npx tsx bench/pages.ts');
const pairs = (JSON.parse(readFileSync('bench/cache/pairs.json', 'utf8')) as Pair[]).filter(({ old, now }) => old.elements.length > 8 && now.elements.length > 8);
const bySite = pairs.map((pair) => ({ site: pair.site, asked: questions(pair) })).filter(({ asked }) => asked.length >= 6);
const everything = bySite.flatMap(({ asked }) => asked);
const start = Date.now();
/** The sites are split in groups, and each group is answered with what the other groups taught. */
const GROUPS = 6;
const weightsFor = new Map<string, Weights>();
for (let group = 0; group < GROUPS; group++) {
  const tested = new Set(bySite.filter((_, index) => index % GROUPS === group).map(({ site }) => site));
  const weights = learn(everything.filter((question) => !tested.has(question.site)));
  for (const site of tested) weightsFor.set(site, weights);
}

const count = (list: Question[], sure: number, weights: (site: string) => Weights) => {
  const total = { right: 0, wrong: 0, stopped: 0 };
  for (const question of list) total[answer(question, weights(question.site), sure).result]++;
  return total;
};
const percent = (part: number, whole: number) => Math.round((1000 * part) / whole) / 10;
const there = everything.filter(({ gone }) => !gone);
const gone = everything.filter(({ gone }) => gone);
const own = (site: string) => weightsFor.get(site)!;
/** Ids give the answer away in the other questions, so the selectors are only tested with links. */
const links = there.filter(({ by }) => by === 'address');
const tally = <K extends string>(list: K[], names: readonly K[]) => Object.fromEntries(names.map((name) => [name, list.filter((item) => item === name).length])) as Record<K, number>;
const RESULTS = ['right', 'wrong', 'stopped'] as const;
/** The clues were chosen while looking at the mistakes in these sites. The others were only opened after that. */
const SEEN = new Set(['pypi.org', 'python.org', 'github.com', 'npmjs.com', 'gov.uk', 'djangoproject.com', 'php.net', 'rubygems.org', 'w3schools.com', 'debian.org', 'gutenberg.org', 'arxiv.org', 'wordpress.org', 'itch.io', 'mercadolivre.com.br', 'openlibrary.org']);
const fresh = links.filter(({ site }) => !SEEN.has(site));
const robot = (list: Question[]) => tally(list.map((question) => whole(question, own(question.site), SURE)), RESULTS);

const summary = {
  sites: bySite.length,
  sure: SURE,
  links: links.length,
  selector: tally(links.map(({ selector }) => selector), ['right', 'wrong', 'nothing']),
  robot: robot(links),
  robotWhenSelectorWasRight: robot(links.filter(({ selector }) => selector === 'right')),
  robotWhenSelectorWasWrong: robot(links.filter(({ selector }) => selector === 'wrong')),
  robotWhenSelectorFoundNothing: robot(links.filter(({ selector }) => selector === 'nothing')),
  fresh: { sites: new Set(fresh.map(({ site }) => site)).size, links: fresh.length, selector: tally(fresh.map(({ selector }) => selector), ['right', 'wrong', 'nothing']), robot: robot(fresh) },
  /** Links and fields, with the right one taken off the page: the only right answer is to stop. */
  gone: { elements: gone.length, ...count(gone, SURE, own) },
  /** Only the search, with links, buttons and fields. */
  search: { elements: there.length, ...count(there, SURE, own) },
};
console.log(JSON.stringify(summary, null, 1));
for (const [name, list] of [['still there', there], ['gone', gone]] as const) {
  console.log(`\n${name}`);
  for (const sure of [0.5, 0.7, 0.8, 0.9, 0.95, 0.98]) {
    const learned = count(list, sure, own);
    const guessed = count(list, sure, () => GUESS);
    console.log(sure, 'right', percent(learned.right, list.length), 'wrong', percent(learned.wrong, list.length), 'stopped', percent(learned.stopped, list.length), '| guesses:', percent(guessed.right, list.length), percent(guessed.wrong, list.length));
  }
}
console.log('\nsite, right/wrong/stopped, wrong when gone, what the selector found');
for (const { site, asked } of bySite) {
  const here = asked.filter(({ gone }) => !gone);
  const { right, wrong, stopped } = count(here, SURE, own);
  console.log(site.padEnd(24), here.length, `${right}/${wrong}/${stopped}`, count(asked.filter(({ gone }) => gone), SURE, own).wrong, ['right', 'wrong', 'nothing'].map((kind) => here.filter((question) => question.selector === kind).length).join('/'));
}
if (process.argv.includes('--wrong')) {
  for (const question of everything) {
    const { result, chance, found } = answer(question, own(question.site), SURE);
    if (result !== 'wrong') continue;
    const best = question.options.find(({ index }) => index === found)!;
    const real = question.options.find(({ right }) => right);
    console.log(`${question.site} ${question.by} ${chance.toFixed(2)} "${question.before.name}" ${question.before.href}${question.before.id} -> "${best.memory.name}" ${best.memory.href}${best.memory.id} | right: ${real ? `"${real.memory.name}"` : 'gone'}`);
  }
}
if (process.argv.includes('--stopped')) {
  for (const question of there) {
    const { result, chance, found } = answer(question, own(question.site), SURE);
    if (result !== 'stopped') continue;
    const best = question.options.find(({ index }) => index === found);
    console.log(`${question.site} ${question.by} ${chance.toFixed(2)} ${best?.right ? 'RIGHT' : 'other'} "${question.before.name}" -> "${best?.memory.name}" ${best ? Object.entries(best.clues).map(([name, amount]) => `${name}${amount === 1 ? '' : `*${amount.toFixed(2)}`}`).join(' ') : ''}`);
  }
}
if (process.argv.includes('--save')) {
  const all = learn(everything);
  writeFileSync('src/core/weights.json', `${JSON.stringify(Object.fromEntries(Object.entries(all).map(([name, value]) => [name, Math.round(value * 100) / 100])), null, 2)}\n`);
  writeFileSync('bench/results.json', `${JSON.stringify(summary, null, 2)}\n`);
}
console.log(`\n${((Date.now() - start) / 1000).toFixed(1)} s`);
