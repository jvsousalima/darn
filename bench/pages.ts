/** Opens the saved pages in a real browser and writes down what is on each one. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import type { Memory } from '../src/core/remember';

export interface Page { elements: Memory[]; copied: string[] }
export interface Pair { site: string; old: Page; now: Page; /** Where each selector copied from the old page leads on the new one. */ leads: number[] }

export async function pairs(): Promise<Pair[]> {
  const bundle = await build({ entryPoints: ['src/core/inside.ts'], bundle: true, format: 'iife', write: false, target: 'es2022' });
  const script = bundle.outputFiles[0]!.text;
  const sites: string[] = JSON.parse(readFileSync('bench/sites.json', 'utf8'));
  const ready = sites.map((site) => ({ site, file: `bench/cache/${site.replace(/\W+/g, '-')}` })).filter(({ file }) => existsSync(`${file}.old.html`) && existsSync(`${file}.new.html`));
  const browser = await chromium.launch({ channel: 'chrome' });
  // The scripts of the saved pages don't run and nothing is downloaded.
  const context = await browser.newContext({ javaScriptEnabled: false });
  await context.route('**/*', (route) => route.abort());
  const found: Pair[] = [];
  for (const { site, file } of ready) {
    const read = async (side: 'old' | 'new', selectors: string[] = []) => {
      const page = await context.newPage();
      const html = `<base href="https://${site}/">${readFileSync(`${file}.${side}.html`, 'utf8').replace(/<meta[^>]+http-equiv[^>]*>|<base[^>]*>/gi, '')}`;
      await page.setContent(html, { waitUntil: 'commit' });
      await page.waitForLoadState('domcontentloaded');
      await page.evaluate(script);
      const result = await page.evaluate((list) => {
        const all = __darn.usable(document);
        const leads = list.map((selector) => {
          const at = document.querySelector(selector);
          return at ? all.indexOf(at) : -2;
        });
        return { elements: all.map((element) => __darn.remember(element, all)), copied: all.map((element) => __darn.copied(element)), leads };
      }, selectors);
      await page.close();
      return result;
    };
    const old = await read('old');
    const now = await read('new', old.copied);
    found.push({ site, old, now, leads: now.leads });
  }
  await browser.close();
  return found;
}

if (process.argv[1]?.endsWith('pages.ts')) {
  mkdirSync('bench/cache', { recursive: true });
  const all = await pairs();
  writeFileSync('bench/cache/pairs.json', JSON.stringify(all));
  for (const { site, old, now } of all) console.log(site, old.elements.length, now.elements.length);
}
