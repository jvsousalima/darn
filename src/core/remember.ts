/** What a thing on a page does. A robot that types never needs to consider buttons. */
export type Kind = 'press' | 'field' | 'choice' | 'text';

/** Everything known about one element, to be able to find it again when the page changes. */
export interface Memory {
  kind: Kind;
  tag: string;
  role: string;
  /** What a person would call it: its text, label or description. */
  name: string;
  id: string;
  testId: string;
  /** The name attribute, which the server depends on and so rarely changes. */
  field: string;
  type: string;
  href: string;
  placeholder: string;
  classes: string[];
  /** The heading above it, or the title of its group. */
  heading: string;
  /** The parts of the page it is in, from the outside in: header, nav, form... */
  places: string[];
  /** Text of the list item, table row or card it belongs to. For a text, what is written beside it. */
  row: string;
  /** Names of the closest things before and after it that can be used. */
  before: string;
  after: string;
  /** From 0, the top of the page, to 1, the end. */
  position: number;
}

const FIELDS = 'input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]):not([type=checkbox]):not([type=radio]), select, textarea, [contenteditable=true], [role=textbox], [role=searchbox], [role=combobox]:not(button)';
const CHOICES = 'input[type=checkbox], input[type=radio], [role=checkbox], [role=radio], [role=switch]';
const PRESSES = 'a[href], button, input[type=submit], input[type=button], input[type=reset], input[type=image], summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=option], [onclick]';
const PLACES = 'header, nav, main, footer, aside, form, dialog, section[aria-label], [role=banner], [role=navigation], [role=main], [role=contentinfo], [role=dialog], [role=search], [role=form]';
const ROWS = 'li, tr, article, [role=row], [role=listitem], [role=article]';
const PLACE_OF_ROLE: Record<string, string> = { banner: 'header', navigation: 'nav', contentinfo: 'footer', search: 'form' };

export const clean = (text: string | null | undefined): string => (text ?? '').replace(/\s+/g, ' ').trim();

export function kindOf(element: Element): Kind {
  if (element.matches(CHOICES)) return 'choice';
  if (element.matches(FIELDS)) return 'field';
  return element.matches(PRESSES) ? 'press' : 'text';
}

export function roleOf(element: Element): string {
  const given = element.getAttribute('role');
  if (given) return given;
  const tag = element.tagName.toLowerCase();
  const type = element.getAttribute('type')?.toLowerCase() ?? '';
  if (tag === 'a') return 'link';
  if (tag === 'button' || tag === 'summary') return 'button';
  if (tag === 'select') return 'combobox';
  if (tag === 'textarea') return 'textbox';
  if (tag !== 'input') return '';
  if (['submit', 'button', 'reset', 'image'].includes(type)) return 'button';
  if (type === 'checkbox' || type === 'radio') return type;
  return type === 'search' ? 'searchbox' : 'textbox';
}

/** Text without what is there only for machines. */
function textOf(element: Element): string {
  let text = '';
  for (const node of element.childNodes) {
    if (node.nodeType === 3) text += node.nodeValue;
    else if (node.nodeType === 1) {
      const child = node as Element;
      if (/^(script|style|noscript|template|select|textarea|input)$/i.test(child.tagName) || child.getAttribute('aria-hidden') === 'true') continue;
      const inner = child.tagName === 'IMG' ? child.getAttribute('alt') : child.getAttribute('aria-label') ?? (child.tagName.toLowerCase() === 'svg' ? child.querySelector('title')?.textContent : textOf(child));
      text += ` ${inner ?? ''} `;
    }
  }
  return text;
}

export function nameOf(element: Element): string {
  const root = element.getRootNode() as Document | ShadowRoot;
  const labelled = element.getAttribute('aria-labelledby')?.split(/\s+/).map((id) => clean(root.getElementById?.(id)?.textContent)).join(' ');
  const options = [
    labelled,
    element.getAttribute('aria-label'),
    ...[...(element as HTMLInputElement).labels ?? []].map((label) => textOf(label)),
    element.matches('input[type=submit], input[type=button], input[type=reset]') ? element.getAttribute('value') ?? 'Submit' : '',
    element.matches('select, textarea, input') ? '' : textOf(element),
    element.getAttribute('alt'),
    element.getAttribute('title'),
    element.getAttribute('placeholder'),
  ];
  return options.map(clean).find(Boolean)?.slice(0, 120) ?? '';
}

/** What is written beside a text, which says what it is: "Total", "Order number". */
function labelOf(element: Element): string {
  for (let at = element; at.parentElement && at.parentElement.tagName !== 'BODY'; at = at.parentElement) {
    const beside = [...at.parentElement.childNodes].filter((node) => node !== at).map((node) => (node.nodeType === 3 ? node.nodeValue : node.nodeType === 1 ? textOf(node as Element) : '')).join(' ');
    // A label is short. More than that is the rest of the page.
    if (clean(beside)) return clean(beside).length <= 40 ? clean(beside) : '';
  }
  return '';
}

function headingOf(element: Element): string {
  const group = element.closest('fieldset, dialog, [role=dialog], [role=group]');
  const title = group?.querySelector('legend, h1, h2, h3, h4');
  if (title && !element.contains(title)) return clean(title.textContent).slice(0, 80);
  // Goes up, looking for a heading that comes before the element at each level.
  for (let at: Element | null = element; at && at.tagName !== 'BODY'; at = at.parentElement) {
    for (let before = at.previousElementSibling; before; before = before.previousElementSibling) {
      if (/^H[1-6]$/.test(before.tagName)) return clean(before.textContent).slice(0, 80);
      const inside = before.querySelectorAll('h1, h2, h3, h4, h5, h6');
      if (inside.length > 0) return clean(inside[inside.length - 1]!.textContent).slice(0, 80);
    }
  }
  return '';
}

function placesOf(element: Element): string[] {
  const places: string[] = [];
  for (let at = element.parentElement; at; at = at.parentElement) {
    if (!at.matches(PLACES)) continue;
    const role = at.getAttribute('role');
    const place = role ? PLACE_OF_ROLE[role] ?? role : at.tagName.toLowerCase();
    if (places[0] !== place) places.unshift(place);
  }
  return places;
}

/** Where a link goes, without what says the same in another way: "https://www.shop.com/help/" and "/help" on the same site. */
function addressOf(element: Element): string {
  const href = element.getAttribute('href')!;
  try {
    const base = new URL(/^https?:/.test(element.baseURI) ? element.baseURI : 'https://here.invalid/');
    const url = new URL(href, base);
    if (!/^https?:$/.test(url.protocol)) return url.protocol === 'javascript:' ? '' : url.href;
    const host = (at: URL) => at.host.replace(/^www\./, '');
    const own = host(url) === host(base);
    if (own && href.trim().startsWith('#')) return url.hash || '#';
    return `${own ? '' : host(url)}${url.pathname.replace(/\/+$/, '')}${url.search}` || '/';
  } catch {
    return href;
  }
}

/** Everything on the page that can be used, in order, including inside components. */
export function usable(root: Document | ShadowRoot | Element, kinds: Kind[] = ['press', 'field', 'choice']): Element[] {
  const found: Element[] = [];
  const selector = kinds.map((kind) => (kind === 'press' ? PRESSES : kind === 'field' ? FIELDS : kind === 'choice' ? CHOICES : '*')).join(', ');
  for (const element of root.querySelectorAll('*')) {
    if (element.shadowRoot) found.push(...usable(element.shadowRoot, kinds));
    if (!element.matches(selector)) continue;
    if (kinds.includes('text') && !element.matches(`${PRESSES}, ${FIELDS}, ${CHOICES}`)) {
      // Only the element that has the text, not everything around it.
      const own = [...element.childNodes].some((node) => node.nodeType === 3 && clean(node.nodeValue));
      if (!own || /^(script|style|noscript|template|title|option)$/i.test(element.tagName)) continue;
    }
    found.push(element);
  }
  return found;
}

export function isVisible(element: Element): boolean {
  if (typeof element.checkVisibility === 'function' && !element.checkVisibility({ visibilityProperty: true })) return false;
  return !(element as HTMLButtonElement).disabled || element.matches('button, input, select, textarea');
}

export function remember(element: Element, around: Element[] = usable(element.ownerDocument)): Memory {
  const index = around.indexOf(element);
  // Something that is not usable has no place in the list: its neighbours are found by order in the page.
  const next = index >= 0 ? index + 1 : around.findIndex((other) => element.compareDocumentPosition(other) & 4 && !element.contains(other));
  const last = index >= 0 ? index - 1 : (next < 0 ? around.length : next) - 1;
  const neighbour = (at: number, step: number) => {
    for (let i = at; i >= 0 && i < around.length && Math.abs(i - at) < 4; i += step) {
      const name = nameOf(around[i]!);
      if (name && !around[i]!.contains(element)) return name.slice(0, 60);
    }
    return '';
  };
  const row = element.closest(ROWS);
  const kind = kindOf(element);
  return {
    kind,
    tag: element.tagName.toLowerCase(),
    role: roleOf(element),
    name: nameOf(element),
    id: element.id,
    testId: ['data-testid', 'data-test', 'data-test-id', 'data-qa', 'data-cy'].map((name) => element.getAttribute(name)).find(Boolean) ?? '',
    field: element.getAttribute('name') ?? '',
    type: element.getAttribute('type')?.toLowerCase() ?? '',
    href: element.hasAttribute('href') ? addressOf(element) : '',
    placeholder: clean(element.getAttribute('placeholder')),
    classes: [...element.classList].slice(0, 12),
    heading: headingOf(element),
    places: placesOf(element),
    row: kind === 'text' ? labelOf(element) : row && row !== element ? clean(textOf(row)).slice(0, 160) : '',
    before: neighbour(last, -1),
    after: next < 0 ? '' : neighbour(next, 1),
    position: around.length > 1 ? Math.round((Math.max(0, index >= 0 ? index : last) / (around.length - 1)) * 1000) / 1000 : 0,
  };
}
