/**
 * Decide se um vídeo é em português. Vale o idioma que o canal declarou; sem declaração,
 * o texto do título e da descrição. É uma estimativa: textos muito curtos podem ficar de fora.
 */

// Palavras comuns em português que não existem (ou quase não aparecem) em espanhol e inglês.
const PORTUGUES = new Set(
  'você voce vocês não nao é com uma um em no na nos nas do da dos das ao aos mais muito meu minha seu sua isso essa esse como fazer sobre até também já só então pra pro foi são está estão vai quem quando porque hoje agora aqui ele ela eles'.split(
    ' ',
  ),
);
const OUTROS = new Set(
  'the and with you your how this that what from for are is of el los las una unos con y pero muy cómo más qué esto esta este hay del al les des une avec pour der die und mit'.split(
    ' ',
  ),
);
/** Escritas que o português não usa. */
const OUTRA_ESCRITA = /[\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Bengali}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Hebrew}\p{Script=Greek}]/u;

export function ehPortugues(declarado: string | null, titulo: string, descricao: string): boolean {
  if (OUTRA_ESCRITA.test(titulo)) return false;
  const idioma = (declarado ?? '').toLowerCase();
  // `zxx` é "sem fala" e `und` é "indeterminado": não dizem nada.
  if (idioma && idioma !== 'zxx' && idioma !== 'und') return idioma === 'pt' || idioma.startsWith('pt-');

  const texto = `${titulo}\n${descricao.slice(0, 600)}`.toLowerCase();
  if (texto.includes('¿') || texto.includes('ñ')) return false;
  const palavras = texto.match(/\p{L}+/gu) ?? [];
  const pt = palavras.filter((p) => PORTUGUES.has(p) || /[ãõ]|ç[aãoõ]/.test(p)).length;
  const outros = palavras.filter((p) => OUTROS.has(p)).length;
  return pt > 0 && pt > outros;
}
