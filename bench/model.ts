import { clues, GUESS, chanceOf, decide, onlyOnes, points, see, settle, weigh, type Candidate, type Clue, type Weights } from '../src/core/find';
import type { Memory } from '../src/core/remember';
import { isGenerated } from '../src/core/words';
import type { Pair } from './pages';

/**
 * One question: "this was on the old page. Where is it on the new one?"
 * The right answer comes from something the robot is not allowed to see: links are matched by their
 * address, and the rest by their id or by the name of the field.
 */
export interface Question {
  site: string;
  by: 'address' | 'id' | 'field';
  before: Memory;
  options: { index: number; memory: Memory; clues: Partial<Weights>; right: boolean }[];
  /** True when the right one was taken off the page, and the right answer is "it is gone". */
  gone: boolean;
  /** What the selector copied from the old page finds on the new one. */
  selector: 'right' | 'wrong' | 'nothing';
  lead: number;
  copied: string;
}

const MOST = 40;

export function questions(pair: Pair): Question[] {
  const { site, old, now } = pair;
  const asked: Question[] = [];
  const add = (by: Question['by'], key: (memory: Memory) => string) => {
    const seen = new Set<string>();
    const list = old.elements.flatMap((memory, index) => {
      const value = key(memory);
      if (!value || seen.has(value)) return [];
      seen.add(value);
      const right = now.elements.map((other) => key(other) === value && other.kind === memory.kind);
      return right.some(Boolean) ? [{ memory, index, right }] : [];
    });
    // The same number from each site, spread over the page, so that a big menu doesn't decide everything.
    const step = Math.max(1, list.length / MOST);
    for (let at = 0; at < list.length; at += step) {
      const { memory, index, right } = list[Math.floor(at)]!;
      const hide = (other: Memory): Memory => by === 'address' ? { ...other, href: '' } : { ...other, id: '', field: '', testId: '' };
      const before = see(hide(memory));
      const ask = (isGone: boolean): Question['options'] => {
        const list = now.elements.flatMap((other, i) => (other.kind === memory.kind && !(isGone && right[i]) ? [{ index: i, memory: other, right: right[i]!, seen: see(hide(other)) }] : []));
        // The robot knows where each link of the new page goes. Only the old address is hidden.
        const only = onlyOnes(list.map(({ memory, seen }) => ({ ...seen, memory })));
        return list.map(({ index, memory, right, seen }) => ({ index, memory, right, clues: clues(before, seen, only) }));
      };
      const lead = pair.leads[index]!;
      const selector = lead === -2 ? 'nothing' : right[lead] ? 'right' : 'wrong';
      asked.push({ site, by, before: memory, options: ask(false), gone: false, selector, lead, copied: old.copied[index]! });
      asked.push({ site, by, before: memory, options: ask(true), gone: true, selector, lead, copied: old.copied[index]! });
    }
  };
  add('address', (memory) => (memory.kind === 'press' && memory.href.length > 1 && !memory.href.startsWith('#') && memory.name ? memory.href : ''));
  add('id', (memory) => (!memory.href && memory.id && !isGenerated(memory.id) ? `${memory.tag}#${memory.id}` : ''));
  add('field', (memory) => (memory.kind !== 'press' && !memory.id && memory.field ? `${memory.type}/${memory.field}` : ''));
  return asked;
}

const names = Object.keys(GUESS) as Clue[];
const GONE = names.indexOf('gone');
/** Things that look nothing like the one being searched teach nothing, and there are hundreds of them. */
const HARD = 25;

/** Finds the points that give the right answers the most chance, without going far from the first guesses. */
export function learn(asked: Question[], pull = 0.02, rounds = 250): Weights {
  const guess = names.map((name) => GUESS[name]);
  const weights = [...guess];
  const speed = names.map(() => 0);
  const many = new Map<string, number>();
  for (const { site } of asked) many.set(site, (many.get(site) ?? 0) + 1);
  // One option after the other: where its clues start, which clues they are and how much of each.
  const ends: number[] = [];
  const which: number[] = [];
  const amounts: number[] = [];
  const right: boolean[] = [];
  const last: number[] = [];
  const hard = (question: Question) => question.options.length <= HARD ? question.options
    : question.options.map((option) => ({ option, points: option.right ? Infinity : points(option.clues, GUESS) })).sort((x, y) => (x.points === y.points ? 0 : y.points - x.points)).slice(0, HARD).map(({ option }) => option);
  for (const question of asked) {
    for (const option of hard(question)) {
      for (const [name, amount] of Object.entries(option.clues)) {
        which.push(names.indexOf(name as Clue));
        amounts.push(amount);
      }
      ends.push(which.length);
      right.push(option.right);
    }
    last.push(ends.length);
  }
  // Each site counts the same.
  const worth = asked.map(({ site }) => 1 / many.get(site)! / many.size);
  const value = new Float64Array(ends.length);
  for (let round = 0; round < rounds; round++) {
    const slope = weights.map((weight, i) => pull * (weight - guess[i]!));
    for (let question = 0, option = 0, clue = 0; question < asked.length; question++) {
      const first = option;
      const firstClue = clue;
      let top = weights[GONE]!;
      for (; option < last[question]!; option++) {
        let sum = 0;
        for (; clue < ends[option]!; clue++) sum += weights[which[clue]!]! * amounts[clue]!;
        value[option] = sum;
        if (sum > top) top = sum;
      }
      const none = Math.exp(weights[GONE]! - top);
      const { gone } = asked[question]!;
      let all = none;
      let good = gone ? none : 1e-12;
      for (let i = first; i < option; i++) {
        value[i] = Math.exp(value[i]! - top);
        all += value[i]!;
        if (right[i]) good += value[i]!;
      }
      slope[GONE]! += worth[question]! * (none / all - (gone ? 1 : 0));
      for (let i = first, at = firstClue; i < option; i++) {
        const push = worth[question]! * (value[i]! / all - (right[i] ? value[i]! / good : 0));
        for (; at < ends[i]!; at++) slope[which[at]!]! += push * amounts[at]!;
      }
    }
    for (let i = 0; i < weights.length; i++) {
      speed[i] = 0.9 * speed[i]! - 0.6 * slope[i]!;
      weights[i]! += speed[i]!;
    }
  }
  // The test asks about everything twice: once with it there, once with it gone. On a real site most things
  // are still somewhere, so the robot supposes that 1 in 4 is gone.
  weights[GONE]! -= Math.log(3);
  return Object.fromEntries(names.map((name, i) => [name, weights[i]!])) as Weights;
}

export type Result = 'right' | 'wrong' | 'stopped';

const weighed = ({ options }: Question, weights: Weights) =>
  weigh(options.map(({ index, memory, clues }): Candidate => ({ index, memory, clues, chance: 0, points: points(clues, weights) })), weights.gone);

/** Only the search: the selector found nothing. */
export function answer(question: Question, weights: Weights, sure: number): { result: Result; chance: number; found: number } {
  const result = weighed(question, weights);
  const given = decide(result, sure);
  const best = result.candidates[0];
  const chance = best ? chanceOf(best, result.candidates) : 0;
  return { result: !given.found ? 'stopped' : isRight(question, given.found.index) ? 'right' : 'wrong', chance, found: best?.index ?? -1 };
}

const isRight = (question: Question, index: number) => question.options.some((option) => option.index === index && option.right);

/** What the robot does with the selector that was copied from the old page. */
export function whole(question: Question, weights: Weights, sure: number): Result {
  const at = question.options.some(({ index }) => index === question.lead) ? question.lead : -1;
  const verdict = settle(weighed(question, weights), question.before, at, question.copied, sure, weights);
  if (verdict.use === 'none') return 'stopped';
  return isRight(question, verdict.use === 'here' ? at : verdict.now.index) ? 'right' : 'wrong';
}
