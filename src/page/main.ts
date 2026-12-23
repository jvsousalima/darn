import '@fontsource-variable/rokkitt';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource-variable/atkinson-hyperlegible-mono';
import './style.css';
import { onLanguage } from './switch';
import { WEIGHTS, type Clue } from '../core/find';
import { local, t } from '../language';
import { showResults } from './results';
import { find, learn, steps, type Known, type Outcome, type Step } from './run';
import { CHANGES, shop, type Change } from './shop';

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
};

const frame = $<HTMLIFrameElement>('#shop');
const thread = $<SVGSVGElement>('#thread');
const html = $<HTMLTextAreaElement>('#html');
const runButton = $<HTMLButtonElement>('#run');
const verdict = $('#verdict');
const changes = new Set<Change>(['ids', 'layout']);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** The shop as it was when the robot learned it, out of sight and with the same width. */
const past = document.createElement('iframe');
past.sandbox.add('allow-same-origin');
past.className = 'past';
past.title = 'The shop before the changes';
past.tabIndex = -1;
past.ariaHidden = 'true';
$('#stage').append(past);

const load = (into: HTMLIFrameElement, body: string) => new Promise<Document>((done) => {
  into.addEventListener('load', () => done(into.contentDocument!), { once: true });
  into.srcdoc = `<!doctype html><html lang="${t('en', 'pt-BR')}"><meta charset="utf-8"><link rel="stylesheet" href="${location.origin}/shop.css"><body>${body}`;
});

let page: Document;
let known = new Map<string, Known>();
let cart = { items: 0, colour: '', coupon: false, saved: false };
/** Changes at each new shop or run, so that an old run stops writing on the page. */
let turn = 0;

const price = () => `${t('$', 'R$ ')}${local((cart.items * 14 * (cart.coupon ? 0.9 : 1)).toFixed(2))}`;

/** The shop's own work, when something in it is pressed by the robot or by a person. */
function press(event: Event) {
  const target = (event.target as Element).closest('a, button');
  if (!target) return;
  event.preventDefault();
  const does = target.getAttribute('data-does');
  const value = (name: string) => page.querySelector<HTMLInputElement>(`[name=${name}]`)?.value ?? '';
  if (does === 'add') cart = { ...cart, items: cart.items + Math.max(1, Number(value('quantity')) || 1), colour: value('colour') };
  if (does === 'save') cart.saved = true;
  if (does === 'coupon') cart.coupon = value('coupon').trim().toUpperCase() === 'WOOL10';
  const items = page.querySelector('[data-shows=items]');
  const total = page.querySelector('[data-shows=total]');
  if (items) items.textContent = [cart.items ? `${cart.items} × ${t('Merino sock yarn', 'Lã merino para meias')}, ${cart.colour}` : t('Nothing here yet', 'Ainda não há nada aqui'), cart.saved ? t('Saved for later: 1', 'Salvo para depois: 1') : ''].filter(Boolean).join('. ');
  if (total) total.textContent = price();
  fit();
}

function fit() {
  frame.style.height = `${page.documentElement.offsetHeight}px`;
}

async function open(body: string) {
  const mine = ++turn;
  thread.replaceChildren();
  cart = { items: 0, colour: '', coupon: false, saved: false };
  const loaded = await load(frame, body);
  if (mine !== turn) return;
  page = loaded;
  page.addEventListener('click', press);
  page.addEventListener('submit', (event) => event.preventDefault());
  fit();
}

const code = (step: Step, selector: (string | Node)[]) => {
  const line = make('code');
  line.append(step.does === 'text' ? 'const total = await robot.' : 'await robot.', `${step.does}('`, ...selector, step.value === undefined ? "')" : `', '${step.value}')`);
  return line;
};

function showScript() {
  $('#script').replaceChildren(...steps().map((step) => {
    const item = make('li');
    item.append(code(step, [step.selector]));
    return item;
  }));
  verdict.replaceChildren();
}

const REASONS: Partial<Record<Clue, [en: string, pt: string]>> = {
  nameEqual: ['same text', 'mesmo texto'], nameMeans: ['text that means the same', 'texto com o mesmo sentido'], nameSimilar: ['similar text', 'texto parecido'],
  idEqual: ['same id', 'mesmo id'], idSimilar: ['similar id', 'id parecido'], testIdEqual: ['same test id', 'mesmo id de teste'],
  fieldEqual: ['same field name', 'mesmo nome de campo'], hrefEqual: ['same address', 'mesmo endereço'], hrefSimilar: ['similar address', 'endereço parecido'],
  classes: ['same classes', 'mesmas classes'], headingEqual: ['under the same heading', 'embaixo do mesmo título'], row: ['in the same row', 'na mesma linha'],
  labelEqual: ['same text beside it', 'mesmo texto ao lado'], beforeEqual: ['after the same thing', 'depois da mesma coisa'], afterEqual: ['before the same thing', 'antes da mesma coisa'],
  placeEqual: ['same part of the page', 'mesma parte da página'], typeEqual: ['same type', 'mesmo tipo'], hints: ['words in common', 'palavras em comum'],
};

const reasons = (outcome: Extract<Outcome, { state: 'mended' }>) => (Object.entries(outcome.now.clues) as [Clue, number][])
  .map(([clue, amount]) => ({ says: REASONS[clue], points: WEIGHTS[clue] * amount }))
  .filter(({ says, points }) => says && points > 0.3).sort((a, b) => b.points - a.points).slice(0, 3).map(({ says }) => t(...says!)).join(', ');

/** Sure, but never 100%. */
const chance = (value: number) => `${Math.min(99, Math.floor(value * 100))}%`;

function showStep(item: Element, step: Step, outcome: Outcome) {
  item.className = outcome.state;
  if (outcome.state === 'mended') {
    item.replaceChildren(code(step, [make('del', step.selector), make('ins', outcome.fix)]), make('p', t(`Now ${outcome.says}. ${chance(outcome.chance)} sure: ${reasons(outcome)}.`, `Agora é o ${outcome.says}. ${chance(outcome.chance)} de certeza: ${reasons(outcome)}.`)));
  } else if (outcome.state === 'lost') {
    const was = known.get(step.selector)?.says ?? step.selector;
    const why = outcome.why === 'gone' ? t(`The ${was} is not in the shop any more.`, `O ${was} não está mais na loja.`) : outcome.why === 'stranger' ? t(`This used to be the ${was}, and now it leads to something else.`, `Aqui ficava o ${was}, e agora leva a outra coisa.`) : t(`The ${was} changed, and the robot is not sure enough of where it is now.`, `O ${was} mudou, e o robô não tem certeza suficiente de onde ele está agora.`);
    item.append(make('p', `${why} ${t('The robot stopped here.', 'O robô parou aqui.')}`));
    const [closest] = outcome.closest;
    if (closest && closest.chance > 0.05) item.append(make('p', `${t('Closest', 'Mais parecido')}: ${closest.says}, ${chance(closest.chance)}.`));
  }
}

const box = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left: left - 4, top: top - 4, width: width + 8, height: height + 8, x: left + width / 2, y: top + height / 2 };
};

/** Sews from where the element was to where it is. */
function sew(step: Step, outcome: Outcome, line: Element) {
  if (outcome.state === 'lost') return;
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const show = (shown: Element | null) => thread.querySelectorAll('g').forEach((other) => other.classList.toggle('current', other === shown));
  thread.append(group);
  show(group);
  // Pointing at a line of the script shows its thread again.
  line.addEventListener('pointerenter', () => show(group));
  line.addEventListener('pointerleave', () => show(null));
  const draw = (tag: string, attributes: Record<string, string | number>) => {
    const shape = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, String(value));
    group.append(shape);
    return shape;
  };
  const now = box(outcome.element);
  draw('rect', { x: now.left, y: now.top, width: now.width, height: now.height, rx: 8, class: `patch ${outcome.state}` });
  const old = past.contentDocument!.querySelector(step.selector);
  if (outcome.state !== 'mended' || !old) return;
  const was = box(old);
  if (Math.hypot(was.x - now.x, was.y - now.y) < 24) return;
  const bend = Math.min(90, Math.abs(was.y - now.y) / 2 + 24);
  const path = `M${was.x} ${was.y} C${was.x + bend} ${was.y + (now.y - was.y) * 0.3} ${now.x + bend} ${was.y + (now.y - was.y) * 0.7} ${now.x} ${now.y}`;
  draw('circle', { cx: was.x, cy: was.y, r: 5, class: 'knot' });
  draw('path', { d: path, class: 'under', pathLength: 100 });
  draw('path', { d: path, class: 'stitch' });
}

function act(step: Step, element: Element): string {
  if (step.does === 'click') (element as HTMLElement).click();
  else if (step.does === 'text') return element.textContent!.trim();
  else (element as HTMLInputElement).value = step.value!;
  return '';
}

/** What a robot that only trusts its selectors would do in the same shop. */
function ordinary(): string {
  for (const [index, { does, selector }] of steps().entries()) {
    const found = page.querySelector(selector);
    if (!found) return t(`Without Darn, the robot stops at line ${index + 1}: nothing matches ${selector}.`, `Sem o Darn, o robô para na linha ${index + 1}: nada corresponde a ${selector}.`);
    const should = past.contentDocument!.querySelector(selector)?.getAttribute('data-does');
    if (does === 'click' && found.getAttribute('data-does') !== should) return t(
      `Without Darn, line ${index + 1} presses “${found.textContent!.trim()}” and the robot carries on as if it had bought the yarn.`,
      `Sem o Darn, a linha ${index + 1} aperta “${found.textContent!.trim()}” e o robô continua como se tivesse comprado a lã.`,
    );
  }
  return '';
}

async function run() {
  await open(html.value);
  const mine = turn;
  showScript();
  const before = await load(past, shop(new Set()));
  if (mine !== turn) return;
  known = learn(before);
  const without = ordinary();
  const lines = [...$('#script').children];
  let mended = 0;
  let total = '';
  for (const [index, step] of steps().entries()) {
    const outcome = find(page, step.selector, known.get(step.selector)!);
    showStep(lines[index]!, step, outcome);
    if (outcome.state === 'lost') {
      verdict.append(make('h2', t('Stopped, so it does nothing wrong', 'Parou, para não fazer nada errado')), make('p', t(
        `A person looks at line ${index + 1}. ${mended ? `The other ${mended === 1 ? 'fix is' : `${mended} fixes are`} ready.` : ''}`,
        `Uma pessoa olha a linha ${index + 1}. ${mended ? (mended === 1 ? 'A outra correção está pronta.' : `As outras ${mended} correções estão prontas.`) : ''}`,
      )));
      if (without) verdict.append(make('p', without));
      return;
    }
    if (outcome.state === 'mended') mended++;
    sew(step, outcome, lines[index]!);
    total = act(step, outcome.element);
    if (!calm.matches) await new Promise((done) => setTimeout(done, outcome.state === 'mended' ? 750 : 350));
    if (mine !== turn) return;
  }
  thread.querySelectorAll('.current').forEach((shape) => shape.classList.remove('current'));
  const bought = cart.items === 2 && cart.colour === t('Mustard', 'Mostarda') && cart.coupon;
  verdict.append(
    make('h2', !bought ? t('It finished, but the order is not right', 'Terminou, mas o pedido não está certo') : mended ? t(`Mended ${mended} ${mended === 1 ? 'line' : 'lines'} and bought the yarn`, `Consertou ${mended} ${mended === 1 ? 'linha' : 'linhas'} e comprou a lã`) : t('Nothing to mend', 'Nada para consertar')),
    make('p', bought
      ? t(`2 skeins in the cart, coupon used, total ${total}.`, `2 novelos no carrinho, cupom usado, total de ${total}.`)
      : t(`The cart has ${cart.items} skeins and the total it read is “${total}”.`, `O carrinho tem ${cart.items} novelos e o total que ele leu é “${total}”.`)),
  );
  if (without) verdict.append(make('p', without));
}

/** The HTML that the page wrote, to know when a person changed it. */
let made = '';
async function change() {
  made = html.value = shop(changes);
  showScript();
  await open(html.value);
}

for (const [name, says] of Object.entries(CHANGES) as [Change, [string, string]][]) {
  const label = make('label');
  const input = make('input');
  input.type = 'checkbox';
  input.checked = changes.has(name);
  input.addEventListener('change', () => {
    changes[input.checked ? 'add' : 'delete'](name);
    void change();
  });
  const text = make('span', t(...says));
  onLanguage(() => { text.textContent = t(...says); });
  label.append(input, text);
  $('#changes').append(label);
}

html.addEventListener('input', () => {
  showScript();
  void open(html.value);
});
runButton.addEventListener('click', () => void run());
$('#reset').addEventListener('click', () => {
  changes.clear();
  document.querySelectorAll<HTMLInputElement>('#changes input').forEach((input) => { input.checked = false; });
  void change();
});
let width = innerWidth;
addEventListener('resize', () => {
  // On phones, the bar of the browser changes the height all the time.
  if (innerWidth === width) return;
  width = innerWidth;
  thread.replaceChildren();
  fit();
});

const speakHere = () => {
  frame.title = t('A small yarn shop', 'Uma pequena loja de lã');
  showResults($('#results'));
};
onLanguage(() => {
  speakHere();
  if (html.value === made) return void change();
  // What the person wrote stays.
  showScript();
  void open(html.value);
});
speakHere();
await change();
