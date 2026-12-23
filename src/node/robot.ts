import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { ElementHandle, Page } from 'playwright-core';
import { judge, type Candidate } from '../core/find';
import type {} from '../core/inside';
import type { Kind, Memory } from '../core/remember';
import { pageScript } from './page-script';

export interface Options {
  /** Where the robot keeps what it knows about each element. Belongs in the repository, next to the script. */
  memory: string;
  /** How sure it must be to go on alone, from 0 to 1. */
  sure?: number;
  /** How long to wait for an element before looking for where it went, in milliseconds. */
  timeout?: number;
  /** Called at each repair. */
  onRepair?: (repair: Repair) => void;
}

export interface Repair {
  /** The selector in the script. */
  selector: string;
  /** The one to put in its place. */
  fix: string;
  before: string;
  now: string;
  chance: number;
  /** `missing`: the selector found nothing. `moved`: it found something, but something else. */
  why: 'missing' | 'moved';
  url: string;
}

export interface Known { memory: Memory; says: string }
export interface File { version: 1; elements: Record<string, Known>; repairs: Repair[] }

/** The robot stopped because going on could press the wrong thing. */
export class Lost extends Error {
  constructor(readonly selector: string, message: string, readonly closest: { says: string; selector: string; chance: number }[] = []) {
    super(message + closest.map((option) => `\n  ${Math.round(option.chance * 100)}% ${option.says}  ${option.selector}`).join(''));
    this.name = 'Lost';
  }
}

const EMPTY: File = { version: 1, elements: {}, repairs: [] };

export class Robot {
  readonly repairs: Repair[] = [];
  private readonly file: File;
  private readonly learned: Record<string, Known> = {};

  constructor(readonly page: Page, private readonly options: Options) {
    this.file = existsSync(options.memory) ? JSON.parse(readFileSync(options.memory, 'utf8')) as File : structuredClone(EMPTY);
  }

  async click(selector: string): Promise<void> {
    await (await this.find(selector)).click();
  }

  async fill(selector: string, text: string): Promise<void> {
    await (await this.find(selector)).fill(text);
  }

  async select(selector: string, value: string): Promise<void> {
    await (await this.find(selector)).selectOption(value);
  }

  async check(selector: string, on = true): Promise<void> {
    await (await this.find(selector)).setChecked(on);
  }

  async text(selector: string): Promise<string> {
    return (await (await this.find(selector)).innerText()).trim();
  }

  private get timeout() {
    return this.options.timeout ?? 5000;
  }

  /** The element that the selector used to find, wherever it is now. */
  async find(selector: string): Promise<ElementHandle<HTMLElement>> {
    const known = this.learned[selector] ?? this.file.elements[selector];
    // After a repair, the rest of the run goes straight to the new place.
    const repaired = this.repairs.findLast((repair) => repair.selector === selector);
    const handle = await this.page.waitForSelector(repaired?.fix ?? selector, { timeout: this.timeout, state: 'visible' }).catch((error: Error) => {
      if (error.name === 'TimeoutError') return null;
      throw error;
    }) as ElementHandle<HTMLElement> | null;
    if (!known) {
      if (!handle) throw new Lost(selector, `Nothing matches ${selector}, and the robot has never seen it, so it can't look for where it went.`);
      await this.learn(selector, handle);
      return handle;
    }

    const { page, at } = await this.look(known.memory.kind, handle);
    const verdict = judge(known.memory, page, at, repaired?.fix ?? selector, this.options.sure);
    if (handle && verdict.use === 'here') {
      await this.learn(selector, handle);
      return handle;
    }
    if (verdict.use !== 'other') {
      const [here] = verdict.use === 'none' && verdict.here ? await this.show([verdict.here]) : [];
      const why = verdict.use === 'none' ? verdict.why : 'unsure';
      throw new Lost(selector, {
        stranger: `${selector} used to be ${known.says}, but now it leads to ${here?.says ?? 'something of another kind'}. The robot stopped before using it.`,
        gone: `${known.says} (${selector}) is not on the page any more.`,
        unsure: `${known.says} (${selector}) changed, and the robot is not sure where it is now.`,
      }[why], verdict.use === 'none' ? await this.show(verdict.closest) : []);
    }
    const [now] = await this.show([verdict.now]);
    const target = await this.element(verdict.now.index);
    const repair: Repair = { selector, fix: now!.selector, before: known.says, now: now!.says, chance: verdict.chance, why: verdict.why, url: this.page.url() };
    this.repairs.push(repair);
    this.options.onRepair?.(repair);
    await this.learn(selector, target);
    return target;
  }

  /** Saves what was learned. Call it at the end: when a run fails half way, what the robot knew before is worth more. */
  finish(): Repair[] {
    const elements = { ...this.file.elements, ...this.learned };
    const waiting = this.file.repairs.filter((old) => !this.repairs.some((repair) => repair.selector === old.selector) && !(old.selector in this.learned));
    // An element that is still broken in the script keeps its old memory until the fix is accepted.
    for (const { selector } of this.repairs) if (this.file.elements[selector]) elements[selector] = this.file.elements[selector];
    writeFileSync(this.options.memory, `${JSON.stringify({ version: 1, elements, repairs: [...waiting, ...this.repairs] } satisfies File, null, 2)}\n`);
    return this.repairs;
  }

  private async ready() {
    if (!await this.page.evaluate(() => '__darn' in globalThis)) await this.page.evaluate(pageScript);
  }

  private async learn(selector: string, handle: ElementHandle) {
    await this.ready();
    this.learned[selector] = await handle.evaluate((element) => ({ memory: __darn.remember(element as Element), says: __darn.describe(element as Element) }));
  }

  /** Everything on the page that could be it, and which of them the selector found. */
  private async look(kind: Kind, handle: ElementHandle | null): Promise<{ page: Memory[]; at: number }> {
    await this.ready();
    return this.page.evaluate(([kind, found]) => {
      const all = __darn.usable(document, [kind]);
      const around = kind === 'text' ? __darn.usable(document) : __darn.usable(document, ['press', 'field', 'choice']);
      const seen = all.filter((element) => element === found || __darn.isVisible(element));
      if (found && !seen.includes(found as Element)) seen.push(found as Element);
      __darn.seen = seen;
      return { page: seen.map((element) => __darn.remember(element, around)), at: seen.indexOf(found as Element) };
    }, [kind, handle] as const);
  }

  private async element(index: number): Promise<ElementHandle<HTMLElement>> {
    return await this.page.evaluateHandle((index) => __darn.seen[index], index) as ElementHandle<HTMLElement>;
  }

  private async show(candidates: Candidate[]) {
    const list = await this.page.evaluate((list) => list.map(({ index, chance }) => ({ says: __darn.describe(__darn.seen[index]!), selectors: __darn.selectorsFor(__darn.seen[index]!), chance })), candidates.map(({ index, chance }) => ({ index, chance })));
    return Promise.all(list.map(async ({ says, selectors, chance }, i) => ({ says, chance, selector: await this.first(selectors, candidates[i]!.index) })));
  }

  /** The first selector that Playwright agrees that finds this element and nothing else. */
  private async first(selectors: string[], index: number): Promise<string> {
    for (const selector of selectors) {
      const found = await this.page.$$(selector);
      if (found.length === 1 && await found[0]!.evaluate((element, index) => element === __darn.seen[index], index)) return selector;
    }
    return selectors.at(-1)!;
  }
}

export const darn = (page: Page, options: Options): Robot => new Robot(page, options);
