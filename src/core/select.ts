import { kindOf, nameOf, roleOf, usable } from './remember';
import { isGenerated } from './words';

const quote = (text: string) => JSON.stringify(text);
const escape = (text: string) => CSS.escape(text);

/** What a browser gives when a person asks it to copy the selector: an id, or a path that counts children. */
export function copied(element: Element): string {
  const steps: string[] = [];
  for (let at: Element | null = element; at; at = at.parentElement) {
    if (at.id) {
      steps.unshift(`#${escape(at.id)}`);
      break;
    }
    const tag = at.tagName.toLowerCase();
    if (tag === 'body' || tag === 'html') {
      steps.unshift(tag);
      break;
    }
    const twins = [...at.parentElement?.children ?? []].filter((other) => other.tagName === at!.tagName);
    steps.unshift(twins.length > 1 ? `${tag}:nth-child(${[...at.parentElement!.children].indexOf(at) + 1})` : tag);
  }
  return steps.join(' > ');
}

/** Selectors that find only this element, the ones that are likely to survive the next change first. */
export function selectorsFor(element: Element): string[] {
  const root = element.getRootNode() as Document | ShadowRoot;
  const tag = element.tagName.toLowerCase();
  const only = (selector: string) => {
    try {
      const all = root.querySelectorAll(selector);
      return all.length === 1 && all[0] === element;
    } catch {
      return false;
    }
  };
  const attribute = (name: string, longest = 90) => {
    const value = element.getAttribute(name);
    return value && value.length < longest ? [`${tag}[${name}=${quote(value)}]`] : [];
  };
  const classes = [...element.classList].filter((name) => !isGenerated(name)).map((name) => `${tag}.${escape(name)}`);
  const plain = [
    ...['data-testid', 'data-test', 'data-test-id', 'data-qa', 'data-cy'].flatMap((name) => attribute(name).map((selector) => selector.slice(tag.length))),
    ...(element.id && !isGenerated(element.id) ? [`#${escape(element.id)}`] : []),
    ...attribute('name'),
  ];
  const others = [...['href', 'aria-label', 'placeholder', 'title'].flatMap((name) => attribute(name)), ...classes, ...attribute('type')];
  const found = plain.filter(only);
  const role = kindOf(element) === 'text' ? '' : roleOf(element);
  const name = nameOf(element);
  if (role && name && name.length < 60 && usable(root).filter((other) => roleOf(other) === role && nameOf(other).toLowerCase() === name.toLowerCase()).length === 1) {
    // Playwright understands this one, and it is how a person would say it.
    found.push(`role=${role}[name=${quote(name)}]`);
  }
  found.push(...others.filter(only));
  for (let at = element.parentElement; at && at.tagName !== 'BODY'; at = at.parentElement) {
    const area = at.localName;
    const near = [
      ...(at.id && !isGenerated(at.id) ? [`#${escape(at.id)}`] : []),
      ...[...at.classList].filter((name) => !isGenerated(name)).map((name) => `${area}.${escape(name)}`),
      ...(['form', 'nav', 'header', 'footer', 'dialog'].includes(area) ? [area] : []),
    ];
    const inside = near.flatMap((place) => [tag, ...plain, ...others].map((option) => `${place} ${option}`)).find(only);
    if (inside) {
      found.push(inside);
      break;
    }
  }
  return [...found, copied(element)];
}

/** A way to say which element it is to a person. */
export function describe(element: Element): string {
  const tag = element.tagName.toLowerCase();
  const what = tag === 'a' ? 'link' : tag === 'input' || tag === 'textarea' ? 'field' : tag === 'select' ? 'list' : tag;
  const name = nameOf(element);
  return name ? `${what} "${name.slice(0, 60)}"` : what;
}
