/** Cliente da função `radar` no Supabase. Só páginas da extensão e o service worker usam. */
import { z } from 'zod';
import type { PedidoRadar } from './pedidos.ts';
import type { Armazem } from './cache.ts';
import { itemSalvo, type ItemSalvo } from './tipos.ts';
import { ErroRadar } from './youtube/falhas.ts';

export const CHAVE_CONEXAO = 'conexao';

const conexao = z.object({ url: z.string(), token: z.string() });
export type Conexao = z.infer<typeof conexao>;

/** `null` enquanto o endereço e o token não forem cadastrados. */
export async function lerConexao(armazem: Armazem): Promise<Conexao | null> {
  const lida = conexao.safeParse((await armazem.get([CHAVE_CONEXAO]))[CHAVE_CONEXAO]);
  return lida.success && lida.data.url && lida.data.token ? lida.data : null;
}

/** Aceita só o endereço de um projeto Supabase, para o token não ir parar em outro servidor. */
export function enderecoDoProjeto(texto: string): string | null {
  const achado = /^https:\/\/[a-z0-9]+\.supabase\.co/.exec(texto.trim());
  return achado ? achado[0] : null;
}

const video = z.object({
  id: z.string(),
  titulo: z.string(),
  canal: z.string(),
  channel_id: z.string(),
  publicado_em: z.string(),
  formato: z.enum(['longo', 'short']).nullable(),
  tags: z.array(z.string()),
  inscritos: z.number().nullable(),
  views: z.number().nullable(),
  outlier: z.number().nullable(),
  vph: z.number().nullable(),
});
export type VideoDoRadar = z.infer<typeof video>;

const tema = z.object({
  tema: z.string(),
  nota: z.number(),
  motivo: z.string(),
  fontes: z.array(z.string()),
  curva: z.array(z.object({ data: z.string(), nota: z.number() })),
  videos: z.array(video),
});
export type Tema = z.infer<typeof tema>;

const canal = z.object({
  id: z.string(),
  titulo: z.string(),
  nicho: z.string(),
  inscritos: z.number().nullable(),
  mediana_views_longo: z.number().nullable(),
  mediana_views_shorts: z.number().nullable(),
  ultimo: video.nullable(),
  maior: video.nullable(),
});
export type Concorrente = z.infer<typeof canal>;

const salvo = z.object({
  tipo: z.enum(['video', 'capa', 'canal']),
  referencia: z.string(),
  titulo: z.string(),
  canal: z.string(),
  tags: z.array(z.string()),
  nota: z.string(),
  salvo_em: z.string(),
});
export type Salvo = z.infer<typeof salvo>;

const pesos = z.object({
  trends: z.number(),
  outliers: z.number(),
  autocomplete: z.number(),
  reddit: z.number(),
  tiktok: z.number(),
});
export type Pesos = z.infer<typeof pesos>;

const rodada = z.object({
  videosNovos: z.number(),
  canaisAtualizados: z.number(),
  temas: z.number(),
  completa: z.boolean(),
  avisos: z.array(z.string()),
});
export type Rodada = z.infer<typeof rodada>;

const respostas = {
  temas: z.object({ data: z.string().nullable(), temas: z.array(tema) }),
  outliers: z.array(video),
  concorrentes: z.array(canal),
  canal: z.object({ monitorado: z.boolean() }),
  monitorar: z.object({ monitorado: z.boolean() }),
  salvos: z.array(salvo),
  salvar: z.null(),
  remover: z.null(),
  salvo: z.boolean(),
  pesos: pesos.nullable(),
  gravarPesos: z.null(),
  palavras: z.array(z.object({ termo: z.string(), nicho: z.string(), busca: z.string(), ativo: z.boolean() })),
  gravarPalavra: z.null(),
  removerPalavra: z.null(),
  estado: z.object({
    ultimaRodada: z.object({ concluida_em: z.string(), detalhe: rodada }).nullable(),
    consumo: z.array(z.object({ metodo: z.string(), unidades: z.number() })),
  }),
} satisfies Record<PedidoRadar['acao'], z.ZodType>;

export type Respostas = { [A in keyof typeof respostas]: z.infer<(typeof respostas)[A]> };

/** `Omit` de `dias`, que tem padrão no servidor. */
export type Pedido =
  | Exclude<PedidoRadar, { acao: 'outliers' } | { acao: 'gravarPalavra' }>
  | (Omit<Extract<PedidoRadar, { acao: 'outliers' }>, 'dias'> & { dias?: number })
  | Extract<PedidoRadar, { acao: 'gravarPalavra' }>;

async function enviar(conta: Conexao, funcao: 'radar' | 'coletar', corpo: unknown, limiteMs: number): Promise<unknown> {
  let resposta: Response;
  try {
    resposta = await fetch(`${conta.url}/functions/v1/${funcao}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-radar-token': conta.token },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(limiteMs),
    });
  } catch {
    throw new ErroRadar('rede', 'Sem resposta do Supabase. Confira a conexão.');
  }
  const dados: unknown = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const detalhe = (dados as { erro?: string } | null)?.erro ?? `HTTP ${resposta.status}`;
    throw new ErroRadar(resposta.status === 401 ? 'chave_recusada' : 'rede', detalhe);
  }
  return dados;
}

async function exigirConexao(armazem: Armazem): Promise<Conexao> {
  const conta = await lerConexao(armazem);
  if (!conta) throw new ErroRadar('sem_chave', 'Falta conectar o banco. Preencha em Configurações.');
  return conta;
}

export async function chamarRadar<P extends Pedido>(armazem: Armazem, pedido: P): Promise<Respostas[P['acao']]> {
  const dados = await enviar(await exigirConexao(armazem), 'radar', pedido, 30_000);
  const lido = respostas[pedido.acao as P['acao']].safeParse((dados as { valor?: unknown } | null)?.valor);
  if (!lido.success) throw new ErroRadar('resposta_invalida', 'O Supabase devolveu um formato inesperado.');
  return lido.data as Respostas[P['acao']];
}

export async function coletarAgora(armazem: Armazem): Promise<Rodada> {
  const lido = rodada.safeParse(await enviar(await exigirConexao(armazem), 'coletar', {}, 150_000));
  if (!lido.success) throw new ErroRadar('resposta_invalida', 'A coleta devolveu um formato inesperado.');
  return lido.data;
}

const PREFIXO_SALVO = 'salvo:';

export const paraBanco = (item: ItemSalvo) => ({ acao: 'salvar' as const, item });

/**
 * Itens salvos antes de o banco ser conectado sobem uma vez e saem do armazenamento local,
 * para o banco ser o único dono deles. Cada um só é apagado depois de gravado.
 */
export async function migrarSalvos(armazem: Armazem): Promise<number> {
  if (!(await lerConexao(armazem))) return 0;
  const locais = Object.entries(await armazem.get(null)).filter(([chave]) => chave.startsWith(PREFIXO_SALVO));
  let migrados = 0;
  for (const [chave, valor] of locais) {
    const item = itemSalvo.safeParse(valor);
    if (!item.success) continue;
    await chamarRadar(armazem, paraBanco(item.data));
    await armazem.remove([chave]);
    migrados++;
  }
  return migrados;
}

/** Salva ou remove, no banco quando conectado e neste Chrome enquanto não. */
export async function alternarSalvo(armazem: Armazem, item: ItemSalvo): Promise<boolean> {
  const chave = `${PREFIXO_SALVO}${item.tipo}:${item.referencia}`;
  const alvo = { tipo: item.tipo, referencia: item.referencia };
  if (await lerConexao(armazem)) {
    await migrarSalvos(armazem);
    if (await chamarRadar(armazem, { acao: 'salvo', ...alvo })) {
      await chamarRadar(armazem, { acao: 'remover', ...alvo });
      return false;
    }
    await chamarRadar(armazem, paraBanco(item));
    return true;
  }
  if (chave in (await armazem.get([chave]))) {
    await armazem.remove([chave]);
    return false;
  }
  await armazem.set({ [chave]: item });
  return true;
}

export async function estaSalvo(armazem: Armazem, tipo: ItemSalvo['tipo'], referencia: string): Promise<boolean> {
  const chave = `${PREFIXO_SALVO}${tipo}:${referencia}`;
  if (chave in (await armazem.get([chave]))) return true;
  return (await lerConexao(armazem)) ? chamarRadar(armazem, { acao: 'salvo', tipo, referencia }) : false;
}
