/**
 * Coleta diária em etapas retomáveis: cada chamada trabalha até o tempo acabar e a próxima
 * continua a partir do que está no banco.
 */
import { criarCache, type Armazem } from '../../../apps/extension/lib/cache.ts';
import { criarMotor } from '../../../apps/extension/lib/motor.ts';
import { contem } from '../../../apps/extension/lib/seo.ts';
import type { Api, Canal, Video } from '../../../apps/extension/lib/youtube/api.ts';
import { ErroRadar } from '../../../apps/extension/lib/youtube/falhas.ts';
import { sugestoes, videosDoRss } from './fontes.ts';
import { comecoDoTermo, pontuarSugestoes } from './sinal-autocomplete.ts';

export const BUSCAS_POR_DIA = 30;
/** Acima disto a coleta para de gastar, deixando folga para a extensão. */
export const TETO_DE_COTA = 8_000;
const CANAIS_POR_RODADA = 25;
const SNAPSHOTS_POR_RODADA = 500;

export interface CanalConhecido {
  id: string;
  monitorado: boolean;
}

export interface VideoGravado {
  video: Video;
  origens: string[];
  termos: string[];
}

export interface Palavra {
  /** Nome do tema, como aparece no painel. */
  termo: string;
  /** O que é digitado no YouTube lá fora. */
  busca: string;
  buscadoEm: string | null;
}

export interface Regua {
  canalId: string;
  longo?: { mediana: number | null; amostra: number };
  short?: { mediana: number | null; amostra: number };
  formatos: { id: string; formato: 'longo' | 'short' }[];
}

export interface Repositorio {
  etapaConcluida(dia: string, etapa: string): Promise<boolean>;
  concluirEtapa(dia: string, etapa: string, detalhe: unknown): Promise<void>;
  palavrasAtivas(): Promise<Palavra[]>;
  marcarBuscada(termo: string, dia: string): Promise<void>;
  canaisMonitorados(): Promise<string[]>;
  gravarCanais(canais: Canal[]): Promise<void>;
  /** Insere ou atualiza, somando origens e termos aos que já existiam. */
  gravarVideos(videos: VideoGravado[]): Promise<void>;
  gravarSnapshots(dia: string, videos: Video[]): Promise<void>;
  gravarSinais(dia: string, sinais: { tema: string; bruto: number; normalizado: number }[]): Promise<void>;
  /** Canais com vídeo recente (ou monitorados) e régua mais velha que o limite. */
  canaisSemRegua(antesDe: string, publicadoDesde: string, quantos: number): Promise<string[]>;
  videosDosCanais(canais: string[], publicadoDesde: string): Promise<string[]>;
  gravarReguas(reguas: Regua[]): Promise<void>;
  videosSemSnapshot(dia: string, publicadoDesde: string, quantos: number): Promise<string[]>;
  marcarIndisponiveis(ids: string[]): Promise<void>;
  /** Vídeos gravados antes de o idioma ser avaliado. */
  videosSemIdioma(quantos: number): Promise<string[]>;
  gravarIdiomas(videos: Video[]): Promise<void>;
  /** Unidades gastas no dia da cota do YouTube. */
  consumoDoDia(): Promise<number>;
  calcularTemas(dia: string): Promise<number>;
}

export interface Resumo {
  dia: string;
  videosNovos: number;
  canaisAtualizados: number;
  snapshots: number;
  temas: number;
  completa: boolean;
  avisos: string[];
}

/** Data de Brasília: é o "dia" do Radar. */
export function diaDoRadar(agora: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}

/** Temas cuja busca aparece no título ou nas tags. */
export function termosDoVideo(video: Video, palavras: readonly Pick<Palavra, 'termo' | 'busca'>[]): string[] {
  const texto = [video.titulo, ...video.tags].join(' ');
  return palavras.filter((p) => contem(texto, p.busca)).map((p) => p.termo);
}

function memoria(): Armazem {
  const dados = new Map<string, unknown>();
  return {
    get: async (chaves) =>
      Object.fromEntries((chaves ?? [...dados.keys()]).filter((c) => dados.has(c)).map((c) => [c, dados.get(c)])),
    set: async (itens) => Object.entries(itens).forEach(([c, v]) => dados.set(c, v)),
    remove: async (chaves) => chaves.forEach((c) => dados.delete(c)),
  };
}

export interface Opcoes {
  api: Api;
  repo: Repositorio;
  buscar: typeof fetch;
  agora: () => number;
  tempoMaximoMs: number;
}

export async function coletar({ api, repo, buscar, agora, tempoMaximoMs }: Opcoes): Promise<Resumo> {
  const inicio = agora();
  const dia = diaDoRadar(inicio);
  const desde = (dias: number) => new Date(inicio - dias * 86_400_000).toISOString();
  const temTempo = () => agora() - inicio < tempoMaximoMs;
  const temCota = async () => (await repo.consumoDoDia()) < TETO_DE_COTA;
  const resumo: Resumo = {
    dia,
    videosNovos: 0,
    canaisAtualizados: 0,
    snapshots: 0,
    temas: 0,
    completa: false,
    avisos: [],
  };

  // 1. Descoberta: uma vez por dia, e de novo quando entra uma palavra ainda não buscada hoje.
  const faltaBuscar = async () =>
    (await repo.palavrasAtivas()).slice(0, BUSCAS_POR_DIA).some((p) => p.buscadoEm !== dia) &&
    !(await repo.etapaConcluida(dia, 'busca_esgotada'));
  if (!(await repo.etapaConcluida(dia, 'descoberta')) || (await faltaBuscar())) {
    const palavras = await repo.palavrasAtivas();
    const origem = new Map<string, { origens: Set<string>; termos: Set<string> }>();
    const anotar = (id: string, nome: string, termo?: string) => {
      const atual = origem.get(id) ?? { origens: new Set<string>(), termos: new Set<string>() };
      atual.origens.add(nome);
      if (termo) atual.termos.add(termo);
      origem.set(id, atual);
    };

    const gravados = new Set<string>();
    const monitorados = await repo.canaisMonitorados();
    for (let i = 0; i < monitorados.length; i += 10) {
      const respostas = await Promise.all(monitorados.slice(i, i + 10).map((c) => videosDoRss(c, buscar)));
      respostas.forEach((ids) => ids?.forEach((id) => anotar(id, 'rss')));
      const falhas = respostas.filter((r) => r === null).length;
      if (falhas) resumo.avisos.push(`RSS sem resposta em ${falhas} canais`);
    }

    const emAlta = await api.emAlta('US');
    emAlta.forEach((v) => anotar(v.id, 'em_alta'));

    const pendentes = palavras.filter((p) => p.buscadoEm !== dia);
    const jaFeitas = palavras.length - pendentes.length;
    for (const { termo, busca } of pendentes.slice(0, Math.max(0, BUSCAS_POR_DIA - jaFeitas))) {
      if (!temTempo()) break;
      let ids: string[];
      try {
        ids = await api.buscarVideos(busca, desde(7));
      } catch (causa) {
        // A cota de busca é separada: sem ela, o resto da coleta continua.
        if (!(causa instanceof ErroRadar && causa.codigo === 'cota_esgotada')) throw causa;
        resumo.avisos.push('Cota de busca do dia esgotada');
        await repo.concluirEtapa(dia, 'busca_esgotada', {});
        break;
      }
      ids.forEach((id) => anotar(id, 'busca', termo));
      // Grava já o que a busca achou: a cota de busca é escassa demais para repetir.
      const achados = await api.videos(ids);
      await salvar(achados);
      achados.forEach((v) => gravados.add(v.id));
      await repo.marcarBuscada(termo, dia);
    }

    emAlta.forEach((v) => gravados.add(v.id));
    const demais = [...origem.keys()].filter((id) => !gravados.has(id));
    await salvar([...emAlta, ...(await api.videos(demais))]);

    if (!(await faltaBuscar())) await repo.concluirEtapa(dia, 'descoberta', { videos: resumo.videosNovos });

    async function salvar(videos: Video[]) {
      if (!videos.length) return;
      const ids = [...new Set(videos.map((v) => v.canalId))];
      await repo.gravarCanais(await api.canais(ids));
      await repo.gravarVideos(
        videos.map((video) => ({
          video,
          origens: [...(origem.get(video.id)?.origens ?? [])],
          termos: [...new Set([...(origem.get(video.id)?.termos ?? []), ...termosDoVideo(video, palavras)])],
        })),
      );
      await repo.gravarSnapshots(dia, videos);
      resumo.videosNovos += videos.length;
    }
  }

  // 2. Autocomplete: não gasta cota, então é medido em toda rodada.
  const sinais: { tema: string; bruto: number; normalizado: number }[] = [];
  for (const { termo, busca } of await repo.palavrasAtivas()) {
    const lista = await sugestoes(comecoDoTermo(busca), buscar);
    if (lista === null) resumo.avisos.push(`Autocomplete sem resposta para "${termo}"`);
    else sinais.push({ ...pontuarSugestoes(busca, lista), tema: termo });
  }
  await repo.gravarSinais(dia, sinais);

  // Vídeos antigos ainda sem idioma avaliado.
  while (temTempo() && (await temCota())) {
    const ids = await repo.videosSemIdioma(SNAPSHOTS_POR_RODADA);
    if (!ids.length) break;
    const videos = await api.videos(ids);
    await repo.gravarIdiomas(videos);
    const voltaram = new Set(videos.map((v) => v.id));
    await repo.marcarIndisponiveis(ids.filter((id) => !voltaram.has(id)));
  }

  // 3. Régua dos canais, com a mesma regra de formato e mediana do card. Vale por 3 dias.
  let reguasPendentes = true;
  while (temTempo() && (await temCota())) {
    const canais = await repo.canaisSemRegua(desde(3), desde(7), CANAIS_POR_RODADA);
    if (!canais.length) {
      reguasPendentes = false;
      break;
    }
    const videos = await api.videos(await repo.videosDosCanais(canais, desde(30)));
    const motor = criarMotor(api, criarCache(memoria(), agora), agora);
    const classificados = await motor.classificar(
      videos.filter((v) => !v.aoVivo).map((video) => ({ video, short: false })),
    );
    await repo.gravarReguas(
      canais.map((canalId) => {
        const doCanal = classificados.filter((c) => c.video.canalId === canalId);
        const regua: Regua = { canalId, formatos: doCanal.map((c) => ({ id: c.video.id, formato: c.formato })) };
        for (const { formato, base } of doCanal) regua[formato] = { mediana: base.mediana, amostra: base.amostra };
        return regua;
      }),
    );
    await repo.gravarSnapshots(dia, videos);
    resumo.canaisAtualizados += canais.length;
  }

  // 4. Foto diária dos vídeos dos últimos 30 dias.
  let snapshotsPendentes = true;
  while (temTempo() && (await temCota())) {
    const ids = await repo.videosSemSnapshot(dia, desde(30), SNAPSHOTS_POR_RODADA);
    if (!ids.length) {
      snapshotsPendentes = false;
      break;
    }
    const videos = await api.videos(ids);
    await repo.gravarSnapshots(dia, videos);
    const voltaram = new Set(videos.map((v) => v.id));
    await repo.marcarIndisponiveis(ids.filter((id) => !voltaram.has(id)));
    resumo.snapshots += videos.length;
  }

  // 5. Notas do dia, sempre com o que já existe.
  resumo.temas = await repo.calcularTemas(dia);
  resumo.completa = !reguasPendentes && !snapshotsPendentes && (await repo.etapaConcluida(dia, 'descoberta'));
  if (!(await temCota())) resumo.avisos.push('Teto de cota do dia atingido');
  await repo.concluirEtapa(dia, 'ultima_rodada', resumo);
  return resumo;
}
