import results from '../../bench/results.json';

const whole = (part: number, all: number) => `${Math.round((100 * part) / all)}%`;
const small = (part: number, all: number) => `${((100 * part) / all).toFixed(1)}%`;

function element(tag: string, text = '', className = ''): HTMLElement {
  const made = document.createElement(tag);
  made.textContent = text;
  if (className) made.className = className;
  return made;
}

/** One bar, with its numbers written under it. */
function bar(title: string, parts: { says: string; amount: number; kind: string }[]): HTMLElement {
  const figure = element('figure');
  const all = parts.reduce((sum, { amount }) => sum + amount, 0);
  const line = element('div', '', 'bar');
  const list = element('ul');
  for (const { says, amount, kind } of parts) {
    const piece = element('span', '', kind);
    piece.style.flexGrow = String(amount);
    line.append(piece);
    const item = element('li', '', kind);
    item.append(element('strong', amount / all < 0.1 ? small(amount, all) : whole(amount, all)), ` ${says}`);
    list.append(item);
  }
  line.ariaHidden = 'true';
  figure.append(element('figcaption', title), line, list);
  return figure;
}

export function showResults(into: HTMLElement) {
  const { sites, links, selector, robot, gone } = results;
  into.append(
    element('p', `${links} links from ${sites} real sites, as they were in early 2021, looked for in the same sites in early 2025.`),
    bar('Selector copied from the browser', [
      { says: 'right link', amount: selector.right, kind: 'right' },
      { says: 'wrong link, with no warning', amount: selector.wrong, kind: 'wrong' },
      { says: 'found nothing', amount: selector.nothing, kind: 'stopped' },
    ]),
    bar('The same selector with Darn', [
      { says: 'right link', amount: robot.right, kind: 'right' },
      { says: 'wrong link', amount: robot.wrong, kind: 'wrong' },
      { says: 'stopped and asked', amount: robot.stopped, kind: 'stopped' },
    ]),
    element('p', `When the right one was taken off the page, Darn chose something else in ${gone.wrong} of ${gone.elements} tries.`),
    element('p', 'The answers come from the address of each link, which Darn could not see in this test. So links that also changed their address are not counted, and those are the harder ones. Each site was answered with what the other sites taught.'),
  );
}
