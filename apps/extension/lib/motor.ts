/** Cruza os dados da API com o cache e entrega o que o card e os selos precisam. */
import type { Cache } from './cache.ts';
import {
  DURACAO_MAXIMA_SHORT_S,
  engajamento,
  frequenciaSemanal,
  horasDesde,
  mediana,
  outlier,
  viewsPorHora,
  type Formato,
} from './formulas.ts';
import { notaSeo } from './seo.ts';
import type { Base, Card, RefDeCanal, ResumoDoCanal, Selo } from './tipos.ts';
import type { Api, Video } from './youtube/api.ts';
import { ErroRadar } from './youtube/falhas.ts';
import { playlistDeEnvios, playlistPorFormato } from './youtube/nao-oficial.ts';

export const VALIDADE_VIDEO_MS = 30 * 60_000;
export const VALIDADE_BASE_MS = 24 * 3_600_000;
export const VIDEOS_NA_MEDIANA = 30;
/** Com menos vídeos que isto a mediana não sustenta um selo. */
export const AMOSTRA_MINIMA = 5;
const PLAYLISTS_EM_PARALELO = 6;

interface BaseGuardada extends Base {
  /** IDs usados, para saber o formato de um vídeo curto. */
  ids: string[];
}

interface Par {
  canalId: string;
  formato: Formato;
}

export interface PedidoDeVideo {
  id: string;
  /** Veio de um link `/shorts/`. */
  short: boolean;
}

const chaveDoPar = ({ canalId, formato }: Par) => `base:${formato}:${canalId}`;

const ehNaoEncontrado = (causa: unknown) => causa instanceof ErroRadar && causa.codigo === 'nao_encontrado';

async function emParalelo<T, R>(itens: readonly T[], limite: number, fazer: (item: T) => Promise<R>): Promise<R[]> {
  const saida = new Array<R>(itens.length);
  let proximo = 0;
  const trabalhar = async () => {
    while (proximo < itens.length) {
      const indice = proximo++;
      saida[indice] = await fazer(itens[indice]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhar));
  return saida;
}

export function criarMotor(api: Api, cache: Cache, agora: () => number) {
  /** Evita que duas abas calculem a mesma régua ao mesmo tempo. */
  const emAndamento = new Map<string, Promise<BaseGuardada>>();

  async function obterVideos(ids: readonly string[]): Promise<Map<string, Video>> {
    const unicos = [...new Set(ids)];
    const guardados = await cache.ler<Video>(unicos.map((id) => `video:${id}`));
    const saida = new Map<string, Video>();
    for (const video of guardados.values()) saida.set(video.id, video);
    const faltam = unicos.filter((id) => !saida.has(id));
    if (faltam.length) {
      const novos = await api.videos(faltam);
      for (const video of novos) saida.set(video.id, video);
      await cache.gravar(
        novos.map((video) => [`video:${video.id}`, video] as const),
        VALIDADE_VIDEO_MS,
      );
    }
    return saida;
  }

  /** `porFormato` indica se a lista já vem filtrada pelo YouTube. */
  async function listarIds({ canalId, formato }: Par): Promise<{ ids: string[]; porFormato: boolean }> {
    const playlist = playlistPorFormato(canalId, formato);
    if (playlist) {
      try {
        return { ids: await api.itensDaPlaylist(playlist, VIDEOS_NA_MEDIANA), porFormato: true };
      } catch (causa) {
        if (!ehNaoEncontrado(causa)) throw causa;
      }
    }
    try {
      return { ids: await api.itensDaPlaylist(playlistDeEnvios(canalId), 50), porFormato: false };
    } catch (causa) {
      if (!ehNaoEncontrado(causa)) throw causa;
      return { ids: [], porFormato: false };
    }
  }

  async function calcularBases(pares: Par[]): Promise<BaseGuardada[]> {
    const listas = await emParalelo(pares, PLAYLISTS_EM_PARALELO, listarIds);
    // Uma só rodada de videos.list para todos os canais, em lotes de 50.
    const videos = new Map(
      (await api.videos([...new Set(listas.flatMap((lista) => lista.ids))])).map((v) => [v.id, v]),
    );
    const bases = pares.map((par, indice): BaseGuardada => {
      const { ids, porFormato } = listas[indice]!;
      const usados = ids
        .flatMap((id) => videos.get(id) ?? [])
        .filter((v) => !v.aoVivo && v.views !== null)
        .filter(
          (v) =>
            porFormato ||
            (v.duracaoS !== null && v.duracaoS > DURACAO_MAXIMA_SHORT_S === (par.formato === 'longo')),
        )
        .slice(0, VIDEOS_NA_MEDIANA);
      return {
        mediana: mediana(usados.map((v) => v.views!)),
        amostra: usados.length,
        coletadoEm: agora(),
        ids: usados.map((v) => v.id),
      };
    });
    await cache.gravar(
      pares.map((par, i) => [chaveDoPar(par), bases[i]!] as const),
      VALIDADE_BASE_MS,
    );
    return bases;
  }

  async function obterBases(pares: readonly Par[]): Promise<Map<string, BaseGuardada>> {
    const unicos = new Map(pares.map((par) => [chaveDoPar(par), par]));
    const saida = await cache.ler<BaseGuardada>([...unicos.keys()]);
    const faltam = [...unicos].filter(([chave]) => !saida.has(chave));
    const novos = faltam.filter(([chave]) => !emAndamento.has(chave));
    if (novos.length) {
      const lote = calcularBases(novos.map(([, par]) => par));
      novos.forEach(([chave], indice) => {
        const promessa = lote.then((bases) => bases[indice]!);
        emAndamento.set(chave, promessa);
        const soltar = () => emAndamento.delete(chave);
        promessa.then(soltar, soltar);
      });
    }
    const esperados = faltam.map(([chave]) => [chave, emAndamento.get(chave)!] as const);
    const prontos = await Promise.all(esperados.map(async ([chave, p]) => [chave, await p] as const));
    for (const [chave, base] of prontos) saida.set(chave, base);
    return saida;
  }

  /**
   * Define o formato e a régua de cada vídeo. Acima de 3 minutos é longo. Até 3 minutos,
   * sem link `/shorts/`, vale a lista do canal em que o vídeo aparece; se não aparece em
   * nenhuma (vídeo antigo), a duração decide por Short.
   */
  async function classificar(videos: ReadonlyArray<{ video: Video; short: boolean }>) {
    const formatoCerto = ({ video, short }: { video: Video; short: boolean }): Formato | null => {
      if (short) return 'short';
      return video.duracaoS !== null && video.duracaoS > DURACAO_MAXIMA_SHORT_S ? 'longo' : null;
    };
    const bases = await obterBases(
      videos.map((item) => ({ canalId: item.video.canalId, formato: formatoCerto(item) ?? 'short' })),
    );
    const naoEstaoNosShorts = videos.filter(
      (item) =>
        formatoCerto(item) === null &&
        !bases.get(chaveDoPar({ canalId: item.video.canalId, formato: 'short' }))!.ids.includes(item.video.id),
    );
    const longas = await obterBases(
      naoEstaoNosShorts.map((item) => ({ canalId: item.video.canalId, formato: 'longo' })),
    );
    return videos.map((item) => {
      const { canalId, id } = item.video;
      let formato = formatoCerto(item) ?? 'short';
      const longa = longas.get(chaveDoPar({ canalId, formato: 'longo' }));
      if (formatoCerto(item) === null && naoEstaoNosShorts.includes(item) && longa?.ids.includes(id)) {
        formato = 'longo';
      }
      const base = (formato === 'longo' && longa) || bases.get(chaveDoPar({ canalId, formato }))!;
      return { ...item, formato, base };
    });
  }

  return {
    /** Formato e régua de cada vídeo. A coleta diária usa a mesma regra do card. */
    classificar,

    /** Números da página do canal: medianas por formato, frequência e vídeos de destaque. */
    async canal(ref: RefDeCanal): Promise<ResumoDoCanal> {
      const canal = await api.canal(ref);
      if (!canal) throw new ErroRadar('nao_encontrado', 'O YouTube não encontrou este canal.');
      const par = (formato: Formato) => ({ canalId: canal.id, formato });
      const bases = await obterBases([par('longo'), par('short')]);
      const regua = (formato: Formato): Base => {
        const { mediana, amostra, coletadoEm } = bases.get(chaveDoPar(par(formato)))!;
        return { mediana, amostra, coletadoEm };
      };
      let envios: string[] = [];
      try {
        envios = await api.itensDaPlaylist(playlistDeEnvios(canal.id), 50);
      } catch (causa) {
        if (!ehNaoEncontrado(causa)) throw causa;
      }
      const videos = [...(await obterVideos(envios)).values()].filter((v) => !v.aoVivo);
      return {
        ...canal,
        longo: regua('longo'),
        short: regua('short'),
        porSemana: frequenciaSemanal(videos.map((v) => v.publicadoEm), agora()),
        melhores: videos
          .flatMap((v) => (v.views === null ? [] : [{ id: v.id, titulo: v.titulo, views: v.views }]))
          .sort((a, b) => b.views - a.views)
          .slice(0, 3),
      };
    },

    async card(id: string, short: boolean): Promise<Card> {
      const video = (await obterVideos([id])).get(id);
      if (!video) throw new ErroRadar('nao_encontrado', 'O YouTube não devolveu dados deste vídeo.');
      const [{ formato, base }] = (await classificar([{ video, short }])) as [
        Awaited<ReturnType<typeof classificar>>[number],
      ];
      const instante = agora();
      const views = video.aoVivo ? null : video.views;
      return {
        id,
        titulo: video.titulo,
        canalId: video.canalId,
        canal: video.canal,
        formato,
        views: video.views,
        publicadoEm: video.publicadoEm,
        idadeHoras: horasDesde(video.publicadoEm, instante),
        vph: viewsPorHora(views, video.publicadoEm, instante),
        engajamento: engajamento(views, video.curtidas, video.comentarios),
        curtidasOcultas: video.curtidas === null,
        outlier: outlier(views, base.mediana),
        base: { mediana: base.mediana, amostra: base.amostra, coletadoEm: base.coletadoEm },
        tags: video.tags,
        seo: notaSeo(video.titulo, video.descricao, video.tags, video.canal),
        aoVivo: video.aoVivo,
      };
    },

    async selos(pedidos: readonly PedidoDeVideo[], minimo: number): Promise<Record<string, Selo>> {
      const videos = await obterVideos(pedidos.map((p) => p.id));
      const validos = pedidos.flatMap(({ id, short }) => {
        const video = videos.get(id);
        return video && !video.aoVivo && video.views !== null ? [{ video, short }] : [];
      });
      const instante = agora();
      const saida: Record<string, Selo> = {};
      for (const { video, base } of await classificar(validos)) {
        const valor = outlier(video.views, base.mediana);
        if (valor === null || base.amostra < AMOSTRA_MINIMA || valor < minimo) continue;
        saida[video.id] = { outlier: valor, vph: viewsPorHora(video.views, video.publicadoEm, instante) };
      }
      return saida;
    },
  };
}
