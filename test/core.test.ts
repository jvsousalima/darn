import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pageScript } from '../scripts/bundle';
import { judge } from '../src/core/find';
import type { Memory } from '../src/core/remember';
import { isGenerated, plain, sameMeaning } from '../src/core/words';
import { accept, fixScript, report } from '../src/node/fix';
import type { Repair } from '../src/node/robot';

const thing = (changes: Partial<Memory>): Memory => ({
  kind: 'press', tag: 'button', role: 'button', name: '', id: '', testId: '', field: '', type: '', href: '', placeholder: '',
  classes: [], heading: '', places: ['main'], row: '', before: '', after: '', position: 0.5, ...changes,
});
const mend = (selector: string, fix: string): Repair => ({ selector, fix, before: 'button "A"', now: 'button "B"', chance: 0.987, why: 'missing', url: 'https://shop.test/' });

describe('words', () => {
  it('reads names written for machines', () => {
    expect(plain('addToCart_btn')).toBe('add to cart btn');
    expect(plain('Configurações')).toBe('configuracoes');
    expect(plain('C++')).toBe('c++');
  });
  it('knows that buttons say the same in many ways', () => {
    expect(sameMeaning('Log in', 'Sign in')).toBe(true);
    expect(sameMeaning('Adicionar ao carrinho', 'Comprar')).toBe(true);
    expect(sameMeaning('Save', 'Delete')).toBe(false);
  });
  it('tells names that a tool made from names that a person chose', () => {
    for (const made of ['css-1a2b3c', ':r3:', 'ember1234', 'radix-4', 'sc-bdvvtL']) expect(isGenerated(made), made).toBe(true);
    for (const chosen of ['add-to-cart', 'email', 'step2', 'btn-primary', 'h1-title', 'col-md-6']) expect(isGenerated(chosen), chosen).toBe(false);
  });
});

describe('the decision', () => {
  const add = thing({ name: 'Add to cart', id: 'add', heading: 'Notebook' });
  it('keeps a selector that still leads to the same thing', () => {
    expect(judge(add, [thing({ name: 'Help' }), add], 1, '#add')).toEqual({ use: 'here' });
  });
  it('does not trust a selector that leads to something else', () => {
    const verdict = judge(add, [thing({ name: 'Delete account', id: 'add', heading: 'Danger' }), thing({ name: 'Add to cart', heading: 'Notebook' })], 0, '#add');
    expect(verdict).toMatchObject({ use: 'other', why: 'moved', now: { index: 1 } });
  });
  it('stops when the old id went to another button and the old one has a new text', () => {
    const page = [thing({ name: 'Save for later', id: 'add', heading: 'Notebook' }), thing({ name: 'Add to basket', heading: 'Notebook' })];
    expect(judge(add, page, 0, '#add')).toMatchObject({ use: 'none', why: 'stranger', closest: [{ index: 1 }] });
  });
  it('accepts a button that only got a new text', () => {
    expect(judge(add, [thing({ name: 'I want it', id: 'add', heading: 'Notebook' }), thing({ name: 'Help' })], 0, '#add')).toEqual({ use: 'here' });
  });
  it('stops when two things are just as likely', () => {
    const row = (position: number) => thing({ name: 'Edit', position });
    expect(judge(thing({ name: 'Edit', id: 'edit-ana', row: 'Ana' }), [row(0.49), row(0.51)], -1, '#add')).toMatchObject({ use: 'none' });
  });
  it('stops when nothing looks like it', () => {
    expect(judge(add, [thing({ name: 'Help' }), thing({ name: 'Privacy' })], -1, '#add')).toMatchObject({ use: 'none', why: 'gone' });
  });
  it('never offers a field to a robot that clicks', () => {
    expect(judge(add, [thing({ name: 'Add to cart', id: 'add', kind: 'field' })], -1, '#add')).toMatchObject({ use: 'none', closest: [] });
  });
  it('accepts that two links to the same place are the same', () => {
    const link = (position: number) => thing({ tag: 'a', role: 'link', name: 'Shipping', href: '/shipping', position });
    expect(judge(link(0.5), [link(0.1), link(0.9)], -1, '#add')).toMatchObject({ use: 'other' });
  });
});

describe('the fix', () => {
  it('changes only whole texts, with the quotes of the script', () => {
    const script = "await robot.click('#go')\nawait robot.click(\"#go\")\nlog('#go home')\nawait robot.click(`#go`)";
    expect(fixScript(script, [mend('#go', "button[name='it']")]).source)
      .toBe("await robot.click('button[name=\\'it\\']')\nawait robot.click(\"button[name='it']\")\nlog('#go home')\nawait robot.click(`button[name='it']`)");
  });
  it('says which selectors are not in the script', () => {
    expect(fixScript('nothing here', [mend('#go', '#now')]).missing).toHaveLength(1);
  });
  it('forgets what was fixed, so that the next run learns it again', () => {
    const repair = mend('#go', '#now');
    const known = { memory: thing({}), says: '' };
    expect(accept({ version: 1, elements: { '#go': known, '#ok': known }, repairs: [repair] }, [repair])).toEqual({ version: 1, elements: { '#ok': known }, repairs: [] });
  });
  it('never says it is 100% sure', () => {
    expect(report([{ ...mend('a|b', '#now'), chance: 0.99999 }])).toContain('| `a\\|b` | `#now` | 99% |');
  });
});

it('the script that goes inside the page is current: npm run bundle', async () => {
  expect(readFileSync('src/node/page-script.ts', 'utf8')).toBe(await pageScript());
});
