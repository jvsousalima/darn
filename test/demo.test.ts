import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { darn } from '../src/node';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { speak, t, type Language } from '../src/language';
import { steps } from '../src/page/run';
import { CHANGES, shop, type Change } from '../src/page/shop';

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch({ channel: 'chrome' }); });
afterAll(() => browser.close());

const names = Object.keys(CHANGES) as Change[];
const mixes = Array.from({ length: 2 ** names.length }, (_, mix) => new Set(names.filter((_, bit) => mix & (1 << bit))));

it.each<Language>(['en', 'pt'])('never does the wrong thing in any version of the shop: %s', async (language) => {
  speak(language);
  const folder = mkdtempSync(join(tmpdir(), 'darn-'));
  const memory = join(folder, 'robot.json');
  const page = await browser.newPage();
  const use = async (changes: Set<Change>, save: boolean) => {
    await page.setContent(`<body>${shop(changes)}`);
    // By the time it is read, the total is not zero any more.
    if (!save) await page.evaluate((total) => { document.querySelector('[data-shows=total]')!.textContent = total; }, t('$25.20', 'R$ 25,20'));
    const robot = darn(page, { memory, timeout: save ? 3000 : 30 });
    const done: string[] = [];
    for (const { selector } of steps()) {
      try {
        done.push(await (await robot.find(selector)).evaluate((element) => element.getAttribute('data-does') ?? element.getAttribute('data-shows') ?? element.getAttribute('name') ?? '?'));
      } catch (error) {
        if ((error as Error).name !== 'Lost') throw error;
        done.push('stopped');
      }
    }
    if (save) robot.finish();
    return done;
  };
  const right = await use(new Set(), true);
  expect(right).toEqual(['colour', 'quantity', 'add', 'coupon', 'coupon', 'total']);
  const stops: string[] = [];
  for (const mix of mixes) {
    const done = await use(mix, false);
    done.forEach((does, step) => {
      const there = !(mix.has('gone') && right[step] === 'coupon');
      if (does === 'stopped') { if (there) stops.push(`${[...mix]}: ${steps()[step]!.selector}`); } else expect(there ? right[step] : 'stopped', `${[...mix]}: ${steps()[step]!.selector}`).toBe(does);
    });
  }
  // Stopping is allowed, but not when the owner only changed ids, order or places.
  expect(stops.filter((stop) => !stop.includes('names') && !stop.includes('gone'))).toEqual([]);
  console.log(`stopped with the element there: ${stops.length}\n${stops.join('\n')}`);
}, 60_000);
