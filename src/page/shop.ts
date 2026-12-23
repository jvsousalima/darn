import { local, t } from '../language';

/** What the owner of the shop can change. */
export const CHANGES = {
  names: ['Rename the buttons', 'Mudar o nome dos botões'],
  ids: ['New ids and classes', 'Ids e classes novos'],
  swap: ['Give the old id to another button', 'Dar o id antigo a outro botão'],
  layout: ['Move everything around', 'Mudar tudo de lugar'],
  gone: ['Remove the coupon box', 'Tirar o campo de cupom'],
} as const;
export type Change = keyof typeof CHANGES;

/** A small yarn shop. `data-does` says what each thing does: the robot never reads it, and the page uses it to know what really happened. */
export function shop(changes: Set<Change>): string {
  const has = (change: Change) => changes.has(change);
  const name = (old: string, now: string) => (has('names') ? now : old);
  const zero = t('$', 'R$ ') + local('0.00');
  // Like the names that a build tool makes: different in every version.
  const mark = (id: string, classes: string, made: string) => (has('ids') ? `class="${made}"` : `id="${id}" class="${classes}"`);
  const add = has('ids')
    ? `<button type="button" data-does="add" class="css-7k2m9x">${name(t('Add to cart', 'Adicionar ao carrinho'), t('Add to basket', 'Adicionar à sacola'))}</button>`
    : `<button type="button" data-does="add" ${has('swap') ? 'id="buy-box-main"' : 'id="add-to-cart"'} class="btn main">${name(t('Add to cart', 'Adicionar ao carrinho'), t('Add to basket', 'Adicionar à sacola'))}</button>`;
  const save = `<button type="button" data-does="save" ${has('swap') ? 'id="add-to-cart"' : has('ids') ? '' : 'id="save-item"'} class="${has('ids') ? 'css-3p8q1z' : 'btn'}">${name(t('Save for later', 'Salvar para depois'), t('Add to wishlist', 'Adicionar aos favoritos'))}</button>`;

  const search = `<form role="search"><input ${mark('search', 'search', 'css-1h4j6t')} name="q" type="search" placeholder="${name(t('Search yarn', 'Buscar lã'), t('What are you making?', 'O que você vai fazer?'))}"><button data-does="search">${name(t('Search', 'Buscar'), t('Find', 'Pesquisar'))}</button></form>`;
  const menu = [['/yarn', t('Yarn', 'Lãs')], ['/needles', t('Needles', 'Agulhas')], ['/patterns', t('Patterns', 'Receitas')]].map(([to, text]) => `<a href="${to}">${text}</a>`);
  const head = `<header><a class="logo" href="/">Loop & Hank</a><nav>${(has('layout') ? menu.reverse() : menu).join('')}</nav>${search}</header>`;

  const colour = `<label>${name(t('Colour', 'Cor'), t('Pick a colour', 'Escolha a cor'))} <select ${mark('colour', 'field', 'css-5r7u2w')} name="colour"><option>${t('Oat', 'Aveia')}</option><option>${t('Mustard', 'Mostarda')}</option><option>${t('Indigo', 'Índigo')}</option></select></label>`;
  const amount = `<label>${name(t('Quantity', 'Quantidade'), t('Skeins', 'Novelos'))} <input ${mark('qty', 'field', 'css-5r7u2w')} name="quantity" type="number" min="1" value="1"></label>`;
  const product = `<section class="product"><div class="picture"></div><div class="buy"><h1>${t('Merino sock yarn', 'Lã merino para meias')}</h1><p>${t('100 g, soft and hard to wear out.', '100 g, macia e resistente.')}</p><p class="price">${zero.replace('0', '14')}</p>${has('layout')
    ? `<div class="line">${save}${add}</div><div class="line">${amount}${colour}</div>`
    : `<div class="line">${colour}${amount}</div><div class="line">${add}${save}</div>`}</div></section>`;

  const coupon = has('gone') ? '' : `<form class="coupon"><input ${mark('coupon', 'field', 'css-8d3f5v')} name="coupon" aria-label="${name(t('Coupon', 'Cupom'), t('Promo code', 'Código promocional'))}" placeholder="${name(t('Coupon', 'Cupom'), t('Promo code', 'Código promocional'))}"><button data-does="coupon" ${mark('apply-coupon', 'btn', 'css-3p8q1z')}>${name(t('Apply', 'Aplicar'), t('Apply code', 'Aplicar código'))}</button></form>`;
  const total = `<p class="line">Total <strong ${mark('cart-total', 'total', 'css-6b9n4c')} data-shows="total">${zero}</strong></p>`;
  const cart = `<section class="cart"><h2>${name(t('Your cart', 'Seu carrinho'), t('Your basket', 'Sua sacola'))}</h2><p data-shows="items">${t('Nothing here yet', 'Ainda não há nada aqui')}</p>${coupon}${total}</section>`;
  const foot = `<footer><a href="/help">${t('Help', 'Ajuda')}</a><a href="/returns">${t('Returns', 'Trocas')}</a><a href="/contact">${t('Contact', 'Contato')}</a></footer>`;
  return `${head}\n<main>\n${has('layout') ? `${cart}\n${product}` : `${product}\n${cart}`}\n</main>\n${foot}`.replace(/></g, '>\n<');
}
