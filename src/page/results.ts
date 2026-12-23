import results from '../../bench/results.json';
import { local, t } from '../language';

const whole = (part: number, all: number) => `${Math.round((100 * part) / all)}%`;
const small = (part: number, all: number) => `${local(((100 * part) / all).toFixed(1))}%`;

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
  into.replaceChildren(
    element('p', t(`${links} links from ${sites} real sites, as they were in early 2021, looked for in the same sites in early 2025.`, `${links} links de ${sites} sites reais, como eram no início de 2021, procurados nos mesmos sites no início de 2025.`)),
    bar(t('Selector copied from the browser', 'Seletor copiado do navegador'), [
      { says: t('right link', 'link certo'), amount: selector.right, kind: 'right' },
      { says: t('wrong link, with no warning', 'link errado, sem aviso'), amount: selector.wrong, kind: 'wrong' },
      { says: t('found nothing', 'não encontrou nada'), amount: selector.nothing, kind: 'stopped' },
    ]),
    bar(t('The same selector with Darn', 'O mesmo seletor com o Darn'), [
      { says: t('right link', 'link certo'), amount: robot.right, kind: 'right' },
      { says: t('wrong link', 'link errado'), amount: robot.wrong, kind: 'wrong' },
      { says: t('stopped and asked', 'parou e perguntou'), amount: robot.stopped, kind: 'stopped' },
    ]),
    element('p', t(`When the right one was taken off the page, Darn chose something else in ${gone.wrong} of ${gone.elements} tries.`, `Quando o link certo foi tirado da página, o Darn escolheu outra coisa em ${gone.wrong} de ${gone.elements} tentativas.`)),
    element('p', t('The answers come from the address of each link, which Darn could not see in this test. So links that also changed their address are not counted, and those are the harder ones. Each site was answered with what the other sites taught.', 'As respostas vêm do endereço de cada link, que o Darn não podia ver neste teste. Por isso, links que também mudaram de endereço não entram na conta, e esses são os mais difíceis. Cada site foi respondido com o que os outros sites ensinaram.')),
  );
}
