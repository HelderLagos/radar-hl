/** YouTube Data API v3. Só métodos de 1 unidade de cota; `search.list` não é usado. */
import { z } from 'zod';
import { duracaoEmSegundos } from '../formulas';
import { ErroRadar } from './falhas';

const contagem = z.coerce.number().int().nonnegative().optional();

const respostaVideos = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      snippet: z.object({
        title: z.string(),
        description: z.string().default(''),
        tags: z.array(z.string()).default([]),
        channelId: z.string(),
        channelTitle: z.string().default(''),
        publishedAt: z.string(),
        liveBroadcastContent: z.string().default('none'),
      }),
      statistics: z.object({ viewCount: contagem, likeCount: contagem, commentCount: contagem }).default({}),
      contentDetails: z.object({ duration: z.string().default('P0D') }).default({ duration: 'P0D' }),
    }),
  ),
});

const respostaPlaylist = z.object({
  items: z.array(z.object({ contentDetails: z.object({ videoId: z.string() }) })),
});

const respostaErro = z.object({
  error: z.object({
    message: z.string().default(''),
    errors: z.array(z.object({ reason: z.string().default('') })).default([]),
  }),
});

export interface Video {
  id: string;
  titulo: string;
  descricao: string;
  tags: string[];
  canalId: string;
  canal: string;
  publicadoEm: string;
  /** Transmissão ao vivo ou agendada. */
  aoVivo: boolean;
  duracaoS: number | null;
  views: number | null;
  curtidas: number | null;
  comentarios: number | null;
}

export interface Dependencias {
  buscar: typeof fetch;
  chave: () => Promise<string>;
  /** Chamado a cada requisição enviada, para o controle de cota. */
  registrarConsumo: (metodo: string, unidades: number) => Promise<void>;
}

export const LOTE_MAXIMO = 50;

export function criarApi({ buscar, chave, registrarConsumo }: Dependencias) {
  async function chamar<T>(metodo: string, parametros: Record<string, string>, formato: z.ZodType<T>): Promise<T> {
    const segredo = await chave();
    if (!segredo) {
      throw new ErroRadar('sem_chave', 'Falta a chave do YouTube. Cadastre em Configurações.');
    }
    const url = new URL(`https://www.googleapis.com/youtube/v3/${metodo}`);
    url.search = new URLSearchParams(parametros).toString();

    let resposta: Response;
    try {
      // A chave vai no cabeçalho para não aparecer em URLs e registros.
      resposta = await buscar(url.toString(), {
        headers: { 'X-goog-api-key': segredo },
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new ErroRadar('rede', 'Sem resposta do YouTube. Confira a conexão e recarregue a página.');
    }
    await registrarConsumo(metodo, 1);

    const corpo: unknown = await resposta.json().catch(() => null);
    if (!resposta.ok) {
      const erro = respostaErro.safeParse(corpo);
      const motivo = erro.success ? (erro.data.error.errors[0]?.reason ?? '') : '';
      const detalhe = erro.success ? erro.data.error.message : `HTTP ${resposta.status}`;
      if (motivo === 'quotaExceeded' || motivo === 'dailyLimitExceeded') {
        throw new ErroRadar('cota_esgotada', 'A cota diária do YouTube acabou. Ela renova à meia-noite do Pacífico.');
      }
      if (resposta.status === 404) throw new ErroRadar('nao_encontrado', detalhe);
      if ([400, 401, 403].includes(resposta.status)) {
        throw new ErroRadar('chave_recusada', `O YouTube recusou o pedido: ${detalhe}`);
      }
      throw new ErroRadar('rede', `O YouTube respondeu com erro: ${detalhe}`);
    }

    const lido = formato.safeParse(corpo);
    if (!lido.success) {
      throw new ErroRadar('resposta_invalida', `O YouTube devolveu um formato inesperado em ${metodo}.`);
    }
    return lido.data;
  }

  return {
    /** Detalhes de vídeos, em lotes de 50. IDs inexistentes ou privados simplesmente não voltam. */
    async videos(ids: readonly string[]): Promise<Video[]> {
      const saida: Video[] = [];
      for (let inicio = 0; inicio < ids.length; inicio += LOTE_MAXIMO) {
        const lote = ids.slice(inicio, inicio + LOTE_MAXIMO);
        const { items } = await chamar(
          'videos',
          { part: 'snippet,statistics,contentDetails', id: lote.join(',') },
          respostaVideos,
        );
        for (const { id, snippet, statistics, contentDetails } of items) {
          saida.push({
            id,
            titulo: snippet.title,
            descricao: snippet.description,
            tags: snippet.tags,
            canalId: snippet.channelId,
            canal: snippet.channelTitle,
            publicadoEm: snippet.publishedAt,
            aoVivo: snippet.liveBroadcastContent !== 'none',
            duracaoS: duracaoEmSegundos(contentDetails.duration),
            views: statistics.viewCount ?? null,
            curtidas: statistics.likeCount ?? null,
            comentarios: statistics.commentCount ?? null,
          });
        }
      }
      return saida;
    },

    /** IDs mais recentes de uma playlist, do mais novo para o mais antigo. */
    async itensDaPlaylist(playlistId: string, quantos: number): Promise<string[]> {
      const { items } = await chamar(
        'playlistItems',
        { part: 'contentDetails', playlistId, maxResults: String(quantos) },
        respostaPlaylist,
      );
      return items.map((item) => item.contentDetails.videoId);
    },
  };
}

export type Api = ReturnType<typeof criarApi>;
