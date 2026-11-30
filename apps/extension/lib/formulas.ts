/** Fórmulas do SPEC.md. Funções puras: o que não dá para saber volta como `null`, nunca como zero. */

export type Formato = 'longo' | 'short';

/** Shorts têm no máximo 3 minutos. Abaixo disso a duração sozinha não decide o formato. */
export const DURACAO_MAXIMA_SHORT_S = 180;

export function mediana(valores: readonly number[]): number | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenados.length / 2);
  const alto = ordenados[meio]!;
  return ordenados.length % 2 === 1 ? alto : (ordenados[meio - 1]! + alto) / 2;
}

export function outlier(views: number | null, medianaDoCanal: number | null): number | null {
  if (views === null || medianaDoCanal === null || medianaDoCanal <= 0) return null;
  return views / medianaDoCanal;
}

export function horasDesde(publicadoEm: string, agora: number): number {
  return (agora - Date.parse(publicadoEm)) / 3_600_000;
}

/** Views por hora. Antes de completar 1 hora o divisor é 1, para o número não explodir. */
export function viewsPorHora(views: number | null, publicadoEm: string, agora: number): number | null {
  const horas = horasDesde(publicadoEm, agora);
  if (views === null || !Number.isFinite(horas) || horas < 0) return null;
  return views / Math.max(horas, 1);
}

/**
 * Engajamento = (curtidas + comentários) / views.
 * Sem curtidas (canal ocultou) não há número. Comentários desativados contam como ausentes.
 */
export function engajamento(
  views: number | null,
  curtidas: number | null,
  comentarios: number | null,
): number | null {
  if (!views || curtidas === null) return null;
  return (curtidas + (comentarios ?? 0)) / views;
}

/** Converte a duração ISO 8601 da API (`PT1H2M3S`) em segundos. */
export function duracaoEmSegundos(iso: string): number | null {
  const partes = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso);
  if (!partes) return null;
  const [, d, h, m, s] = partes;
  return Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0);
}

/**
 * Vídeos por semana, contando do envio mais antigo da amostra até agora, com no mínimo 1 semana.
 * Canal parado há tempos aparece com frequência baixa.
 */
export function frequenciaSemanal(publicacoes: readonly string[], agora: number): number | null {
  if (publicacoes.length < 2) return null;
  const maisAntiga = Math.min(...publicacoes.map((p) => Date.parse(p)));
  return publicacoes.length / Math.max((agora - maisAntiga) / (7 * 86_400_000), 1);
}
