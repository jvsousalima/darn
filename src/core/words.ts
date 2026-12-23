/** Words that buttons use for the same thing. English and Portuguese, because the first robots were for Brazilian shops. */
const SAME = [
  'log in|login|sign in|signin|entrar|acessar|fazer login|iniciar sessao',
  'log out|logout|sign out|signout|sair|encerrar sessao',
  'sign up|signup|register|create account|create an account|join|cadastrar|cadastre se|criar conta|registrar',
  'add to cart|add to basket|add to bag|buy|buy now|purchase|comprar|comprar agora|adicionar ao carrinho|adicionar a sacola|colocar no carrinho',
  'cart|basket|bag|shopping cart|my cart|view cart|carrinho|sacola|meu carrinho|ver carrinho',
  'checkout|check out|proceed to checkout|go to checkout|place order|complete order|finalizar compra|finalizar pedido|fechar pedido|concluir compra',
  'search|find|look up|buscar|busca|pesquisar|pesquisa|procurar',
  'send|submit|enviar',
  'save|save changes|apply|salvar|gravar|salvar alteracoes|aplicar',
  'delete|remove|trash|discard|excluir|apagar|remover|deletar',
  'cancel|dismiss|cancelar',
  'close|fechar',
  'next|continue|forward|proximo|proxima|continuar|avancar|seguinte',
  'back|previous|prev|voltar|anterior',
  'download|get|baixar|descargar',
  'edit|change|modify|editar|alterar|modificar',
  'help|support|help center|help centre|ajuda|suporte|central de ajuda|atendimento',
  'about|about us|who we are|sobre|sobre nos|quem somos',
  'contact|contact us|get in touch|contato|fale conosco',
  'settings|preferences|options|configuracoes|preferencias|opcoes|ajustes',
  'email|e mail|email address|e mail address|endereco de email',
  'password|senha',
  'user|username|user name|usuario|nome de usuario',
  'quantity|qty|quantidade|qtd|qtde',
  'colour|color|cor',
  'size|tamanho',
  'zip|zip code|postal code|postcode|cep',
  'coupon|promo code|discount code|voucher|gift code|cupom|codigo promocional|cupom de desconto',
  'privacy|privacy policy|privacy notice|privacidade|politica de privacidade',
  'terms|terms of use|terms of service|terms and conditions|termos|termos de uso',
  'docs|documentation|documentacao',
  'jobs|careers|work with us|vagas|carreiras|trabalhe conosco',
];

const MEANING = new Map<string, number>();
SAME.forEach((group, index) => group.split('|').forEach((phrase) => MEANING.set(phrase, index)));
const SMALL = new Set('a an the to of for and or in on at my your our us with de do da dos das o os as e para em no na um uma se'.split(' '));

/** Small letters, no accents, no symbols: "addToCart_btn" becomes "add to cart btn". */
export const plain = (text: string): string => text
  .replace(/([a-z\d])([A-Z])/g, '$1 $2')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim();

const stem = (word: string): string => (word.length > 4 ? word.replace(/(ies|es|s)$/, '') : word);

export const words = (text: string): Set<string> => new Set(plain(text).split(' ').filter((word) => word && !SMALL.has(word)).map(stem));

/** The number of the group of words that say the same, or nothing when it is not one of the common ones. */
export const meaningOf = (text: string): number | undefined => MEANING.get(plain(text));

export const sameMeaning = (a: string, b: string): boolean => meaningOf(a) !== undefined && meaningOf(a) === meaningOf(b);

/** How many of the words are shared, from 0 to 1. */
export function overlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return (2 * shared) / (a.size + b.size);
}

/** Made by a machine, so a different one appears in the next version of the site: "css-1q2w3e", "ember1234", ":r3:". */
export const isGenerated = (value: string): boolean =>
  /^:|\d{4,}|^(ember|ext-|radix|react-|mui-|yui|headlessui|__next)/i.test(value)
  || /(^|[-_])(?=[a-z]*\d)(?=\d*[a-z])[a-z\d]{5,}$/i.test(value) && /\d[a-z]+\d|[a-z]\d[a-z]/i.test(value)
  || /^(css|sc|jsx|jss|svelte|chakra)-/i.test(value);
