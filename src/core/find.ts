import type { Memory } from './remember';
import learned from './weights.json';
import { isGenerated, meaningOf, overlap, plain, sameMeaning, words } from './words';

/**
 * Each clue adds points when it speaks for a candidate and removes them when it speaks against.
 * The points were learned from real sites that changed (see bench/), starting from the guesses here.
 */
export const GUESS = {
  nameEqual: 4, /** No other thing on the page has this text. */ nameOnly: 1.5, /** Several words are harder to repeat by accident than one. */ nameLong: 1, nameMeans: 3, /** No other thing on the page means this. */ meansOnly: 1.5, nameSimilar: 2.5, nameOther: -2,
  idEqual: 4, idSimilar: 1, idOther: -0.3,
  testIdEqual: 6, testIdOther: -0.5,
  /** The server depends on the name of a field, so it rarely changes. */
  fieldEqual: 4, fieldOnly: 4.5, fieldOther: -0.5,
  hrefEqual: 4, hrefSimilar: 1.5, hrefOther: -0.7,
  hints: 1,
  typeEqual: 0.7, typeOther: -0.7,
  tagEqual: 0.3, roleOther: -0.7,
  classes: 1,
  headingEqual: 1.2, headingOther: -0.2,
  placeEqual: 0.7, placeOther: -0.5,
  row: 1.5,
  /** What is written beside a text that the robot reads: the "Total" of "Total $25.20". */
  labelEqual: 4.5, labelOther: -1,
  beforeEqual: 1, afterEqual: 1,
  far: -1.5,
  /** Points that a candidate must beat for "it is gone" not to be the answer. */
  gone: 5,
};
export type Clue = keyof typeof GUESS;
export type Weights = Record<Clue, number>;
export const WEIGHTS: Weights = { ...GUESS, ...learned };

/** What is compared, prepared once for each element. */
interface Seen { memory: Memory; name: string; nameWords: Set<string>; hints: Set<string>; id: Set<string>; href: Set<string>; classes: Set<string>; row: Set<string>; heading: string; place: string }

const lastPlace = (memory: Memory) => memory.places.filter((place) => place !== 'main').at(-1) ?? 'main';

export function see(memory: Memory): Seen {
  const classes = memory.classes.filter((name) => !isGenerated(name));
  return {
    memory,
    name: plain(memory.name),
    nameWords: words(memory.name),
    // The same word often moves between the text, the id and the description.
    hints: words([memory.name, isGenerated(memory.id) ? '' : memory.id, memory.testId, memory.field, memory.placeholder].join(' ')),
    id: isGenerated(memory.id) ? new Set() : words(memory.id),
    href: words(memory.href),
    classes: new Set(classes),
    row: words(memory.row),
    heading: plain(memory.heading),
    place: lastPlace(memory),
  };
}

const shape = (text: string) => text.replace(/\d[\d.,]*/g, '0');

/** The clues about whether two elements, from two versions of a page, are the same one. */
export function clues(before: Seen, now: Seen, only: Only = NONE): Partial<Weights> {
  const a = before.memory;
  const b = now.memory;
  const found: Partial<Weights> = {};
  if (a.kind === 'text' && before.name !== now.name) {
    // What the robot reads is there because it changes. A price is still a price.
    if (shape(a.name) === shape(b.name)) found.nameSimilar = 1;
  } else if (before.name && now.name) {
    const similar = overlap(before.nameWords, now.nameWords);
    if (before.name === now.name) {
      found.nameEqual = 1;
      if (only.names.has(now.name)) found.nameOnly = 1;
      if (before.nameWords.size > 1) found.nameLong = Math.min(3, before.nameWords.size - 1) / 3;
    } else if (sameMeaning(a.name, b.name)) {
      found.nameMeans = 1;
      if (only.meanings.has(meaningOf(b.name)!)) found.meansOnly = 1;
    }
    else if (similar >= 0.4) found.nameSimilar = similar;
    else found.nameOther = 1;
  } else if (before.name) found.nameOther = 0.5;
  if (before.id.size && now.id.size) {
    if (a.id === b.id) found.idEqual = 1;
    else if (overlap(before.id, now.id) >= 0.5) found.idSimilar = 1;
    else found.idOther = 1;
  }
  if (a.testId && b.testId) found[a.testId === b.testId ? 'testIdEqual' : 'testIdOther'] = 1;
  if (a.field && b.field) {
    found[a.field === b.field ? 'fieldEqual' : 'fieldOther'] = 1;
    if (a.field === b.field && only.fields.has(b.field)) found.fieldOnly = 1;
  }
  if (a.href && b.href) {
    if (a.href === b.href) found.hrefEqual = 1;
    else if (overlap(before.href, now.href) >= 0.5) found.hrefSimilar = 1;
    else found.hrefOther = 1;
  }
  const hints = overlap(before.hints, now.hints);
  if (hints) found.hints = hints;
  if (a.type && b.type) found[a.type === b.type ? 'typeEqual' : 'typeOther'] = 1;
  if (a.tag === b.tag) found.tagEqual = 1;
  if (a.role !== b.role) found.roleOther = 1;
  const classes = overlap(before.classes, now.classes);
  if (classes) found.classes = classes;
  if (before.heading && now.heading) found[before.heading === now.heading ? 'headingEqual' : 'headingOther'] = 1;
  found[before.place === now.place ? 'placeEqual' : 'placeOther'] = 1;
  if (a.kind === 'text') {
    if (a.row && b.row) found[plain(a.row) === plain(b.row) ? 'labelEqual' : 'labelOther'] = 1;
  } else {
    const row = overlap(before.row, now.row);
    if (row) found.row = row;
  }
  if (a.before && a.before === b.before) found.beforeEqual = 1;
  if (a.after && a.after === b.after) found.afterEqual = 1;
  const distance = Math.abs(a.position - b.position);
  if (distance > 0.05) found.far = distance;
  return found;
}

export const points = (found: Partial<Weights>, weights: Weights = WEIGHTS): number =>
  Object.entries(found).reduce((sum, [clue, amount]) => sum + weights[clue as Clue] * amount, 0);

export interface Candidate { index: number; memory: Memory; clues: Partial<Weights>; points: number; chance: number }
export interface Search {
  /** Best first. */
  candidates: Candidate[];
  /** Chance that the element is not on the page any more. */
  gone: number;
}

/** What only one thing on the page has. Two links with the same text and address count as one. */
export interface Only { names: Set<string>; meanings: Set<number>; fields: Set<string> }
const NONE: Only = { names: new Set(), meanings: new Set(), fields: new Set() };

export function onlyOnes(page: Seen[]): Only {
  const once = <T>(value: (seen: Seen) => T | undefined | '') => {
    const places = new Map<T, Set<string>>();
    page.forEach((seen, index) => {
      const key = value(seen);
      if (key === undefined || key === '') return;
      if (!places.has(key)) places.set(key, new Set());
      places.get(key)!.add(seen.memory.href && !seen.memory.href.startsWith('#') ? seen.memory.href : String(index));
    });
    return new Set([...places].filter(([, found]) => found.size === 1).map(([key]) => key));
  };
  return { names: once((seen) => seen.name), meanings: once((seen) => meaningOf(seen.memory.name)), fields: once((seen) => seen.memory.field) };
}

/** Compares what was remembered with everything on the page. The chances of all candidates and of "it is gone" add up to 1. */
export function search(before: Memory, page: Memory[], weights: Weights = WEIGHTS): Search {
  const old = see(before);
  // A robot that types can't use a button, and one that clicks shouldn't write.
  const same = page.flatMap((memory, index) => (memory.kind === before.kind ? [{ index, seen: see(memory) }] : []));
  const only = onlyOnes(same.map(({ seen }) => seen));
  const candidates = same.map(({ index, seen }): Candidate => {
    const found = clues(old, seen, only);
    return { index, memory: seen.memory, clues: found, points: points(found, weights), chance: 0 };
  });
  return weigh(candidates, weights.gone);
}

/** Turns points into chances. */
export function weigh(candidates: Candidate[], none: number): Search {
  const top = Math.max(none, ...candidates.map((candidate) => candidate.points));
  const total = Math.exp(none - top) + candidates.reduce((sum, candidate) => sum + Math.exp(candidate.points - top), 0);
  for (const candidate of candidates) candidate.chance = Math.exp(candidate.points - top) / total;
  candidates.sort((a, b) => b.points - a.points);
  return { candidates, gone: Math.exp(none - top) / total };
}

/** Two links with the same address do the same, so doubt between them is not doubt. */
export function chanceOf(candidate: Candidate, all: Candidate[]): number {
  const { href } = candidate.memory;
  if (!href || href === '#') return candidate.chance;
  return all.reduce((sum, other) => sum + (other.memory.href === href ? other.chance : 0), 0);
}

export type Answer =
  | { found: Candidate; chance: number }
  /** It could be more than one, or none: a person decides. */
  | { found: null; reason: 'gone' | 'unsure'; closest: Candidate[] };

export const SURE = 0.9;

export function decide(result: Search, sure = SURE): Answer {
  const best = result.candidates[0];
  const chance = best ? chanceOf(best, result.candidates) : 0;
  if (best && chance >= sure) return { found: best, chance };
  return { found: null, reason: result.gone > 0.9 ? 'gone' : 'unsure', closest: result.candidates.slice(0, 3) };
}

/** Below this, what the selector found is probably not what it used to find. */
const STRANGER = 0.05;

export type Verdict =
  /** The selector still leads to the right element. */
  | { use: 'here' }
  | { use: 'other'; now: Candidate; chance: number; why: 'missing' | 'moved' }
  | { use: 'none'; why: 'gone' | 'unsure' | 'stranger'; closest: Candidate[]; here?: Candidate };

/** How many points better another element must be for the robot to doubt its selector. */
const RIVAL = 1;

/** Points of what the selector found, without the ones that only repeat the selector: "#add" always finds the id "add". */
function own(here: Candidate, before: Memory, selector: string, weights: Weights): number {
  const left = { ...here.clues };
  const said = (value: string) => value !== '' && selector.includes(value);
  if (said(before.id)) {
    delete left.idEqual;
    delete left.hints;
  }
  if (said(before.testId)) delete left.testIdEqual;
  if (said(before.field)) {
    delete left.fieldEqual;
    delete left.fieldOnly;
  }
  if (said(before.href)) delete left.hrefEqual;
  return points(left, weights);
}

/** What to do when the selector finds the element number `at` of the page, or nothing (-1). */
export const judge = (before: Memory, page: Memory[], at: number, selector: string, sure = SURE): Verdict => settle(search(before, page), before, at, selector, sure);

export function settle(result: Search, before: Memory, at: number, selector: string, sure = SURE, weights = WEIGHTS): Verdict {
  const here = result.candidates.find((candidate) => candidate.index === at);
  // The text that a robot reads is expected to change, so only the selector counts.
  if (here && before.kind === 'text') return { use: 'here' };
  const answer = decide(result, sure);
  if (here && chanceOf(here, result.candidates) >= STRANGER) {
    const { href } = here.memory;
    const rival = result.candidates.find((other) => other !== here && !(href && other.memory.href === href));
    const doubt = rival && (rival.clues.nameEqual || rival.clues.nameMeans) && !here.clues.nameEqual && !here.clues.nameMeans && rival.points > own(here, before, selector, weights) + RIVAL;
    if (!doubt) return { use: 'here' };
    if (answer.found === here) return { use: 'none', why: 'stranger', closest: [rival], here };
  }
  if (answer.found) return { use: 'other', now: answer.found, chance: answer.chance, why: at >= 0 ? 'moved' : 'missing' };
  return { use: 'none', why: at >= 0 ? 'stranger' : answer.reason, closest: answer.closest.filter((candidate) => candidate !== here), ...(here ? { here } : {}) };
}
