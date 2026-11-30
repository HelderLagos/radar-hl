/** Consumo diário da cota. O dia vira à meia-noite do horário do Pacífico, como no YouTube. */
import type { Armazem } from './cache.ts';

export interface Consumo {
  dia: string;
  total: number;
  porMetodo: Record<string, number>;
}

export const COTA_DIARIA = 10_000;
export const PREFIXO_CONSUMO = 'consumo:';

export function diaDaCota(agora: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}

export async function lerConsumo(armazem: Armazem, agora: number): Promise<Consumo> {
  const dia = diaDaCota(agora);
  const chave = PREFIXO_CONSUMO + dia;
  return ((await armazem.get([chave]))[chave] as Consumo | undefined) ?? { dia, total: 0, porMetodo: {} };
}

export function criarRegistro(armazem: Armazem, agora: () => number) {
  let fila: Promise<void> = Promise.resolve();
  /** Gravações em fila, porque várias requisições terminam juntas. */
  return (metodo: string, unidades: number): Promise<void> => {
    fila = fila
      .then(async () => {
        const atual = await lerConsumo(armazem, agora());
        await armazem.set({
          [PREFIXO_CONSUMO + atual.dia]: {
            dia: atual.dia,
            total: atual.total + unidades,
            porMetodo: { ...atual.porMetodo, [metodo]: (atual.porMetodo[metodo] ?? 0) + unidades },
          } satisfies Consumo,
        });
      })
      .catch((causa: unknown) => console.warn('Radar HL: não deu para registrar a cota.', causa));
    return fila;
  };
}
