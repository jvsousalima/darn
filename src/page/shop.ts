/** What the owner of the shop can change. */
export const CHANGES = {
  names: 'Rename the buttons',
  ids: 'New ids and classes',
  swap: 'Give the old id to another button',
  layout: 'Move everything around',
  gone: 'Remove the coupon box',
} as const;
export type Change = keyof typeof CHANGES;

/** A small yarn shop. `data-does` says what each thing does: the robot never reads it, and the page uses it to know what really happened. */
export function shop(changes: Set<Change>): string {
  const has = (change: Change) => changes.has(change);
  const name = (old: string, now: string) => (has('names') ? now : old);
  // Like the names that a build tool makes: different in every version.
  const mark = (id: string, classes: string, made: string) => (has('ids') ? `class="${made}"` : `id="${id}" class="${classes}"`);
  const add = has('ids')
    ? `<button type="button" data-does="add" class="css-7k2m9x">${name('Add to cart', 'Add to basket')}</button>`
    : `<button type="button" data-does="add" ${has('swap') ? 'id="buy-box-main"' : 'id="add-to-cart"'} class="btn main">${name('Add to cart', 'Add to basket')}</button>`;
  const save = `<button type="button" data-does="save" ${has('swap') ? 'id="add-to-cart"' : has('ids') ? '' : 'id="save-item"'} class="${has('ids') ? 'css-3p8q1z' : 'btn'}">${name('Save for later', 'Add to wishlist')}</button>`;

  const search = `<form role="search"><input ${mark('search', 'search', 'css-1h4j6t')} name="q" type="search" placeholder="${name('Search yarn', 'What are you making?')}"><button data-does="search">${name('Search', 'Find')}</button></form>`;
  const menu = [['/yarn', 'Yarn'], ['/needles', 'Needles'], ['/patterns', 'Patterns']].map(([to, text]) => `<a href="${to}">${text}</a>`);
  const head = `<header><a class="logo" href="/">Loop & Hank</a><nav>${(has('layout') ? menu.reverse() : menu).join('')}</nav>${search}</header>`;

  const colour = `<label>${name('Colour', 'Pick a colour')} <select ${mark('colour', 'field', 'css-5r7u2w')} name="colour"><option>Oat</option><option>Mustard</option><option>Indigo</option></select></label>`;
  const amount = `<label>${name('Quantity', 'Skeins')} <input ${mark('qty', 'field', 'css-5r7u2w')} name="quantity" type="number" min="1" value="1"></label>`;
  const product = `<section class="product"><div class="picture"></div><div class="buy"><h1>Merino sock yarn</h1><p>100 g, soft and hard to wear out.</p><p class="price">$14.00</p>${has('layout')
    ? `<div class="line">${save}${add}</div><div class="line">${amount}${colour}</div>`
    : `<div class="line">${colour}${amount}</div><div class="line">${add}${save}</div>`}</div></section>`;

  const coupon = has('gone') ? '' : `<form class="coupon"><input ${mark('coupon', 'field', 'css-8d3f5v')} name="coupon" aria-label="${name('Coupon', 'Promo code')}" placeholder="${name('Coupon', 'Promo code')}"><button data-does="coupon" ${mark('apply-coupon', 'btn', 'css-3p8q1z')}>${name('Apply', 'Apply code')}</button></form>`;
  const total = `<p class="line">Total <strong ${mark('cart-total', 'total', 'css-6b9n4c')} data-shows="total">$0.00</strong></p>`;
  const cart = `<section class="cart"><h2>${name('Your cart', 'Your basket')}</h2><p data-shows="items">Nothing here yet</p>${coupon}${total}</section>`;
  const foot = '<footer><a href="/help">Help</a><a href="/returns">Returns</a><a href="/contact">Contact</a></footer>';
  return `${head}\n<main>\n${has('layout') ? `${cart}\n${product}` : `${product}\n${cart}`}\n</main>\n${foot}`.replace(/></g, '>\n<');
}
