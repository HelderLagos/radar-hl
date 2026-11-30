/** Cache local com validade. Cada entrada tem a própria chave, para gravações não se atropelarem. */

export interface Armazem {
  get(chaves: string[] | null): Promise<Record<string, unknown>>;
  set(itens: Record<string, unknown>): Promise<void>;
  remove(chaves: string[]): Promise<void>;
}

export const PREFIXO_CACHE = 'cache:';

interface Entrada<T> {
  expiraEm: number;
  valor: T;
}

export function criarCache(armazem: Armazem, agora: () => number) {
  async function apagar(deveSair: (entrada: Entrada<unknown>) => boolean): Promise<number> {
    const tudo = await armazem.get(null);
    const chaves = Object.entries(tudo)
      .filter(([chave, entrada]) => chave.startsWith(PREFIXO_CACHE) && deveSair(entrada as Entrada<unknown>))
      .map(([chave]) => chave);
    if (chaves.length) await armazem.remove(chaves);
    return chaves.length;
  }

  return {
    async ler<T>(chaves: string[]): Promise<Map<string, T>> {
      const saida = new Map<string, T>();
      if (!chaves.length) return saida;
      const lidas = await armazem.get(chaves.map((c) => PREFIXO_CACHE + c));
      for (const chave of chaves) {
        const entrada = lidas[PREFIXO_CACHE + chave] as Entrada<T> | undefined;
        if (entrada && entrada.expiraEm > agora()) saida.set(chave, entrada.valor);
      }
      return saida;
    },

    /** Falha de gravação (disco ou espaço cheio) não derruba a resposta: só perde o cache. */
    async gravar<T>(itens: ReadonlyArray<readonly [string, T]>, validadeMs: number): Promise<void> {
      if (!itens.length) return;
      const expiraEm = agora() + validadeMs;
      const lote = Object.fromEntries(
        itens.map(([chave, valor]) => [PREFIXO_CACHE + chave, { expiraEm, valor }]),
      );
      try {
        await armazem.set(lote);
      } catch (causa) {
        console.warn('Radar HL: cache cheio ou indisponível, limpando.', causa);
        await apagar(() => true);
      }
    },

    limparVencidos: () => apagar((entrada) => !(entrada.expiraEm > agora())),
    limparTudo: () => apagar(() => true),
  };
}

export type Cache = ReturnType<typeof criarCache>;
