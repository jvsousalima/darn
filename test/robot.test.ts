import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { darn, Lost } from '../src/node';

const before = readFileSync('test/sites/shop-before.html', 'utf8');
const after = readFileSync('test/sites/shop-after.html', 'utf8');
let browser: Browser;
let page: Page;
let memory: string;
beforeAll(async () => { browser = await chromium.launch({ channel: 'chrome' }); });
afterAll(() => browser.close());
beforeEach(async () => {
  page = await browser.newPage();
  memory = join(mkdtempSync(join(tmpdir(), 'darn-')), 'robot.json');
  return () => page.close();
});
const pressed = () => page.evaluate(() => {
  (globalThis as { log?: string[] }).log = [];
  document.addEventListener('click', (event) => { event.preventDefault(); (globalThis as unknown as { log: string[] }).log.push((event.target as Element).textContent!); });
});
const log = () => page.evaluate(() => (globalThis as unknown as { log: string[] }).log);

/** One visit to the shop, to learn it. */
async function visit() {
  await page.setContent(before);
  // Without this, the form takes the robot to another page.
  await page.evaluate(() => { document.addEventListener('submit', (event) => event.preventDefault()); });
  const robot = darn(page, { memory, timeout: 300 });
  await robot.fill('#q', 'pen');
  await robot.fill('#qty', '2');
  await robot.click('#add-to-cart');
  await robot.fill('#email', 'a@b.c');
  await robot.click('#join');
  expect(await robot.text('.price')).toBe('$12.00');
  expect(robot.finish()).toEqual([]);
}

describe('the robot', () => {
  it('finds everything after the site changes, and proposes the fixes', async () => {
    await visit();
    await page.setContent(after);
    await pressed();
    const robot = darn(page, { memory, timeout: 300 });
    await robot.fill('#qty', '3');
    await robot.click('#add-to-cart');
    await robot.fill('#email', 'a@b.c');
    await robot.click('#join');
    expect(await robot.text('.price')).toBe('$12.00');
    // The old id is now on another button. A robot that trusts it saves for later instead of buying.
    expect(await log()).toEqual(['Add to cart', 'Subscribe']);
    expect(await page.inputValue('[name=quantity]')).toBe('3');
    expect(robot.finish().map(({ selector, fix, why }) => [selector, fix, why])).toEqual([
      ['#qty', 'input[name="quantity"]', 'missing'],
      ['#add-to-cart', '[data-testid="buy"]', 'moved'],
      ['#email', 'input[name="email"]', 'missing'],
      ['#join', 'role=button[name="Subscribe"]', 'missing'],
      ['.price', expect.any(String), 'missing'],
    ]);
  });

  it('stops when the element is gone, and changes nothing in what it knows', async () => {
    await visit();
    const known = readFileSync(memory, 'utf8');
    await page.setContent(after);
    const robot = darn(page, { memory, timeout: 300 });
    await expect(robot.fill('#q', 'pen')).rejects.toThrow(Lost);
    expect(readFileSync(memory, 'utf8')).toBe(known);
  });

  it('stops before pressing a button that took the old id', async () => {
    await visit();
    await page.setContent(after.replace('>Add to cart<', '>Add to basket<'));
    await pressed();
    await expect(darn(page, { memory, timeout: 300 }).click('#add-to-cart')).rejects.toThrow(/now it leads to button "Save for later"[\s\S]*Add to basket/);
    expect(await log()).toEqual([]);
  });

  it('waits for elements that take a while to appear', async () => {
    await visit();
    await page.setContent('<p>Loading</p>');
    await page.evaluate((html) => { setTimeout(() => { document.body.innerHTML = html; }, 500); }, before);
    const robot = darn(page, { memory, timeout: 3000 });
    await robot.fill('#q', 'pen');
    expect(robot.finish()).toEqual([]);
  });

  it('says so when it has never seen the element', async () => {
    await page.setContent(before);
    await expect(darn(page, { memory, timeout: 100 }).click('#nothing')).rejects.toThrow(/never seen it/);
  });
});
