/** A coleta inteira, trocando só o YouTube e o banco. Rode com `pnpm test:funcoes`. */
import { criarApi } from '../../../apps/extension/lib/youtube/api.ts';
import { coletar, diaDoRadar, termosDoVideo, type Repositorio } from './coleta.ts';
import { tokenValido } from './servidor.ts';
import { comecoDoTermo, pontuarSugestoes } from './sinal-autocomplete.ts';

function igual(recebido: unknown, esperado: unknown, nome = '') {
  const [a, b] = [JSON.stringify(recebido), JSON.stringify(esperado)];
  if (a !== b) throw new Error(`${nome}: esperado ${b}, veio ${a}`);
}

const AGORA = Date.parse('2026-12-01T10:00:00Z');
const id = (nome: string) => nome.padEnd(11, '_');

function youtube() {
  const chamadas: string[] = [];
  const buscar = (async (entrada: string) => {
    const url = new URL(entrada);
    if (url.hostname === 'suggestqueries.google.com') {
      return Response.json([url.searchParams.get('q'), ['outra coisa', 'edicao com ia grátis', 'edição com ia']]);
    }
    if (url.pathname === '/feeds/videos.xml') {
      return new Response(`<feed><entry><yt:videoId>${id('rss')}</yt:videoId></entry></feed>`);
    }
    const metodo = url.pathname.split('/').pop()!;
    chamadas.push(metodo);
    if (metodo === 'search') return Response.json({ items: [{ id: { videoId: id('busca') } }] });
    if (metodo === 'channels') {
      return Response.json({
        items: url.searchParams.get('id')!.split(',').map((c) => ({
          id: c,
          snippet: { title: c },
          statistics: { subscriberCount: '500' },
        })),
      });
    }
    if (metodo === 'playlistItems') {
      return Response.json({ items: ['b1', 'b2', 'b3', 'b4', 'b5'].map((v) => ({ contentDetails: { videoId: id(v) } })) });
    }
    const ids = url.searchParams.get('chart') ? [id('alta')] : url.searchParams.get('id')!.split(',');
    return Response.json({
      items: ids.filter((v) => !v.startsWith('sumiu')).map((v) => ({
        id: v,
        snippet: { title: 'Edição com IA na prática', channelId: 'UCcanal', publishedAt: '2026-11-30T10:00:00Z' },
        statistics: { viewCount: '100' },
        contentDetails: { duration: 'PT8M' },
      })),
    });
  }) as typeof fetch;
  const api = criarApi({ buscar, chave: async () => 'chave', registrarConsumo: async () => {} });
  return { api, buscar, chamadas };
}

function bancoFalso() {
  const estado = {
    etapas: new Set<string>(),
    buscadas: new Map<string, string>(),
    videos: new Map<string, { origens: string[]; termos: string[] }>(),
    fotos: new Set<string>(),
    reguas: [] as unknown[],
    sinais: [] as unknown[],
    pendentes: ['UCcanal'],
    consumo: 0,
    indisponiveis: [] as string[],
    semFoto: [id('sumiu')],
    semIdioma: [id('antigo')],
    avaliados: [] as string[],
  };
  const repo: Repositorio = {
    etapaConcluida: async (dia, etapa) => estado.etapas.has(dia + etapa),
    concluirEtapa: async (dia, etapa) => void estado.etapas.add(dia + etapa),
    palavrasAtivas: async () => [
      { termo: 'edição com ia', busca: 'edição com ia', buscadoEm: estado.buscadas.get('edição com ia') ?? null },
    ],
    marcarBuscada: async (termo, dia) => void estado.buscadas.set(termo, dia),
    canaisMonitorados: async () => ['UCmonitorado'],
    gravarCanais: async () => {},
    gravarVideos: async (videos) => videos.forEach((v) => estado.videos.set(v.video.id, v)),
    gravarSnapshots: async (_dia, videos) => videos.forEach((v) => estado.fotos.add(v.id)),
    gravarSinais: async (_dia, sinais) => void estado.sinais.push(...sinais),
    canaisSemRegua: async () => estado.pendentes.splice(0),
    videosDosCanais: async () => [id('busca')],
    gravarReguas: async (reguas) => void estado.reguas.push(...reguas),
    videosSemSnapshot: async () => estado.semFoto.splice(0),
    marcarIndisponiveis: async (ids) => void estado.indisponiveis.push(...ids),
    videosSemIdioma: async () => estado.semIdioma.splice(0),
    gravarIdiomas: async (videos) => void estado.avaliados.push(...videos.map((v) => v.id)),
    consumoDoDia: async () => estado.consumo,
    calcularTemas: async () => 1,
  };
  return { estado, repo };
}

Deno.test('usa o dia de Brasília', () => {
  igual(diaDoRadar(Date.parse('2026-12-01T02:00:00Z')), '2026-11-30');
});

Deno.test('liga o vídeo ao termo pelo título ou pelas tags, sem acento', () => {
  const video = { titulo: 'AI video editing', tags: ['reels'] } as never;
  const palavras = [
    { termo: 'edição com ia', busca: 'ai editing' },
    { termo: 'reels', busca: 'reels' },
    { termo: 'tráfego pago', busca: 'paid ads' },
  ];
  igual(termosDoVideo(video, palavras), ['edição com ia', 'reels']);
});

Deno.test('rodada completa grava descoberta, régua, fotos e sinais', async () => {
  const { api, buscar, chamadas } = youtube();
  const { estado, repo } = bancoFalso();
  const opcoes = { api, repo, buscar, agora: () => AGORA, tempoMaximoMs: 60_000 };
  const resumo = await coletar(opcoes);

  igual(resumo.completa, true, 'completa');
  igual(resumo.avisos, [], 'avisos');
  igual([...estado.videos.keys()].sort(), [id('alta'), id('busca'), id('rss')], 'vídeos');
  igual(estado.videos.get(id('busca'))!.origens, ['busca'], 'origem');
  igual(estado.videos.get(id('busca'))!.termos, ['edição com ia'], 'termos');
  igual(estado.sinais, [{ tema: 'edição com ia', bruto: 2, normalizado: 0.9 }], 'sinais');
  igual(estado.avaliados, [id('antigo')], 'idiomas');
  igual(estado.reguas, [
    { canalId: 'UCcanal', formatos: [{ id: id('busca'), formato: 'longo' }], longo: { mediana: 100, amostra: 5 } },
  ], 'régua');
  igual(estado.indisponiveis, [id('sumiu')], 'indisponíveis');

  // Segunda rodada no mesmo dia não repete a busca.
  await coletar(opcoes);
  igual(chamadas.filter((c) => c === 'search').length, 1, 'buscas');
});

Deno.test('palavra nova é buscada na rodada seguinte do mesmo dia', async () => {
  const { api, buscar, chamadas } = youtube();
  const { repo } = bancoFalso();
  const palavras = [{ termo: 'edição com ia', busca: 'edição com ia', buscadoEm: null as string | null }];
  repo.palavrasAtivas = async () => palavras.map((p) => ({ ...p }));
  repo.marcarBuscada = async (termo, dia) => void (palavras.find((p) => p.termo === termo)!.buscadoEm = dia);
  const opcoes = { api, repo, buscar, agora: () => AGORA, tempoMaximoMs: 60_000 };
  await coletar(opcoes);
  palavras.push({ termo: 'branding', busca: 'branding', buscadoEm: null });
  await coletar(opcoes);
  await coletar(opcoes);
  igual(chamadas.filter((c) => c === 'search').length, 2);
});

Deno.test('autocomplete: começo do termo e posição', () => {
  igual(comecoDoTermo('claude'), 'clau');
  igual(comecoDoTermo('redes sociais'), 'redes');
  igual(pontuarSugestoes('marca', ['mario', 'Marcação']).normalizado, 0.9);
  igual(pontuarSugestoes('marca', ['mario']), { tema: 'marca', bruto: 0, normalizado: 0 });
});

Deno.test('respeita o teto de cota e avisa', async () => {
  const { api, buscar } = youtube();
  const { estado, repo } = bancoFalso();
  estado.consumo = 9_000;
  const resumo = await coletar({ api, repo, buscar, agora: () => AGORA, tempoMaximoMs: 60_000 });
  igual(resumo.completa, false);
  igual(estado.reguas, []);
  igual(resumo.avisos, ['Teto de cota do dia atingido']);
});

Deno.test('só aceita o token certo e longo', async () => {
  const token = 'a'.repeat(48);
  igual(await tokenValido(token, token), true);
  igual(await tokenValido('b'.repeat(48), token), false);
  igual(await tokenValido(null, token), false);
  igual(await tokenValido('curto', 'curto'), false);
});
