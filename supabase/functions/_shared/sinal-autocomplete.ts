/**
 * Sinal A: o YouTube sugere o termo quando alguém começa a digitar? Digita-se só o começo
 * (a primeira palavra, ou 4 letras se o termo tem uma palavra) e vale a posição da primeira
 * sugestão que contém o termo: 1ª vale 1, 10ª vale 0,1, ausente vale 0.
 */
import { normalizar } from '../../../apps/extension/lib/seo.ts';

export function comecoDoTermo(termo: string): string {
  const [primeira = '', ...resto] = termo.trim().split(/\s+/);
  return resto.length ? primeira : [...primeira].slice(0, 4).join('');
}

export function pontuarSugestoes(termo: string, sugestoes: readonly string[]) {
  const alvo = normalizar(termo);
  const posicao = sugestoes.slice(0, 10).findIndex((s) => normalizar(s).includes(alvo)) + 1;
  return { tema: termo, bruto: posicao, normalizado: posicao ? (11 - posicao) / 10 : 0 };
}
