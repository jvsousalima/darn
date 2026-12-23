/** What runs inside the page that the robot is using. */
import { isVisible, remember, usable, type Kind } from './remember';
import { copied, describe, selectorsFor } from './select';

export const inside = { remember, usable, isVisible, copied, describe, selectorsFor };
export type Inside = typeof inside;

declare global {
  // eslint-disable-next-line no-var
  var __darn: Inside & { seen: Element[] };
}
globalThis.__darn ??= { ...inside, seen: [] };
export type { Kind };
