/** O banco por trás da coleta. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { diaDaCota } from '../../../apps/extension/lib/consumo.ts';
import { ehPortugues } from '../../../apps/extension/lib/idioma.ts';
import type { Repositorio } from './coleta.ts';

/** Transforma o erro do Supabase em exceção, com o passo que falhou. */
export function exigir<T>(passo: string, resposta: { data: T; error: { message: string } | null }): T {
  if (resposta.error) throw new Error(`${passo}: ${resposta.error.message}`);
  return resposta.data;
}

/** O PostgREST limita linhas por resposta e o tamanho do endereço nos filtros `in`. */
const LOTE = 200;
const emLotes = <T>(itens: T[]) =>
  Array.from({ length: Math.ceil(itens.length / LOTE) }, (_, i) => itens.slice(i * LOTE, (i + 1) * LOTE));

export function criarRepositorio(db: SupabaseClient): Repositorio {
  return {
    async etapaConcluida(dia, etapa) {
      const linhas = exigir('ler etapa', await db.from('collection_runs').select('etapa').match({ dia, etapa }));
      return (linhas ?? []).length > 0;
    },
    async concluirEtapa(dia, etapa, detalhe) {
      exigir(
        'concluir etapa',
        await db.from('collection_runs').upsert({ dia, etapa, detalhe, concluida_em: new Date().toISOString() }),
      );
    },
    async palavrasAtivas() {
      const linhas = exigir(
        'ler palavras',
        await db.from('keywords').select('termo, termo_busca, buscado_em').eq('ativo', true).order('id'),
      );
      return (linhas ?? []).map((l) => ({
        termo: l.termo as string,
        busca: (l.termo_busca as string) || (l.termo as string),
        buscadoEm: l.buscado_em as string | null,
      }));
    },
    async marcarBuscada(termo, dia) {
      exigir('marcar busca', await db.from('keywords').update({ buscado_em: dia }).eq('termo', termo));
    },
    async canaisMonitorados() {
      const linhas = exigir(
        'ler canais',
        await db.from('channels').select('id').eq('monitorado', true).limit(200),
      );
      return (linhas ?? []).map((l) => l.id as string);
    },
    async gravarCanais(canais) {
      if (!canais.length) return;
      // Só estas colunas: monitorado, nicho e régua ficam como estão.
      exigir(
        'gravar canais',
        await db.from('channels').upsert(
          canais.map((c) => ({
            id: c.id,
            titulo: c.titulo,
            inscritos: c.inscritos,
            atualizado_em: new Date().toISOString(),
          })),
        ),
      );
    },
    async gravarVideos(videos) {
      for (const lote of emLotes(videos)) {
        const antigos = exigir(
          'ler vídeos',
          await db.from('videos').select('id, origens, termos').in('id', lote.map((v) => v.video.id)),
        );
        const porId = new Map((antigos ?? []).map((l) => [l.id as string, l]));
        const unir = (a: string[] | undefined, b: string[]) => [...new Set([...(a ?? []), ...b])];
        exigir(
          'gravar vídeos',
          await db.from('videos').upsert(
            lote.map(({ video, origens, termos }) => ({
              id: video.id,
              channel_id: video.canalId,
              titulo: video.titulo,
              publicado_em: video.publicadoEm,
              duracao: video.duracaoS,
              tags: video.tags,
              url_capa: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
              ao_vivo: video.aoVivo,
              portugues: ehPortugues(video.idioma, video.titulo, video.descricao),
              indisponivel: false,
              origens: unir(porId.get(video.id)?.origens, origens),
              termos: unir(porId.get(video.id)?.termos, termos),
            })),
          ),
        );
      }
    },
    async gravarSnapshots(dia, videos) {
      // A régua traz vídeos antigos que não estão no banco: só fotografa os que estão.
      for (const lote of emLotes(videos)) {
        const existentes = exigir(
          'conferir vídeos',
          await db.from('videos').select('id').in('id', lote.map((v) => v.id)),
        );
        const ids = new Set((existentes ?? []).map((l) => l.id as string));
        const linhas = lote
          .filter((v) => ids.has(v.id))
          .map((v) => ({
            video_id: v.id,
            dia,
            coletado_em: new Date().toISOString(),
            views: v.views,
            likes: v.curtidas,
            comentarios: v.comentarios,
          }));
        if (linhas.length) exigir('gravar snapshots', await db.from('video_snapshots').upsert(linhas));
      }
    },
    async gravarSinais(dia, sinais) {
      if (!sinais.length) return;
      exigir(
        'gravar sinais',
        await db.from('signals').upsert(
          sinais.map((s) => ({
            tema: s.tema,
            fonte: 'autocomplete',
            data: dia,
            valor_bruto: s.bruto,
            valor_normalizado: s.normalizado,
          })),
        ),
      );
    },
    async canaisSemRegua(antesDe, publicadoDesde, quantos) {
      const vencida = `regua_em.is.null,regua_em.lt."${antesDe}"`;
      const monitorados = exigir(
        'ler monitorados sem régua',
        await db.from('channels').select('id').eq('monitorado', true).or(vencida).limit(quantos),
      );
      const recentes = exigir(
        'ler canais sem régua',
        await db
          .from('channels')
          .select('id, videos!inner(id)')
          .gte('videos.publicado_em', publicadoDesde)
          .or(vencida)
          .limit(quantos),
      );
      return [...new Set([...(monitorados ?? []), ...(recentes ?? [])].map((l) => l.id as string))].slice(0, quantos);
    },
    async videosDosCanais(canais, publicadoDesde) {
      const linhas = exigir(
        'ler vídeos dos canais',
        await db
          .from('videos')
          .select('id')
          .in('channel_id', canais)
          .gte('publicado_em', publicadoDesde)
          .eq('indisponivel', false)
          .order('publicado_em', { ascending: false })
          .limit(1000),
      );
      return (linhas ?? []).map((l) => l.id as string);
    },
    async gravarReguas(reguas) {
      for (const regua of reguas) {
        const mudanca: Record<string, unknown> = { regua_em: new Date().toISOString() };
        if (regua.longo) {
          mudanca.mediana_views_longo = regua.longo.mediana;
          mudanca.amostra_longo = regua.longo.amostra;
        }
        if (regua.short) {
          mudanca.mediana_views_shorts = regua.short.mediana;
          mudanca.amostra_shorts = regua.short.amostra;
        }
        exigir('gravar régua', await db.from('channels').update(mudanca).eq('id', regua.canalId));
      }
      for (const formato of ['longo', 'short'] as const) {
        const ids = reguas.flatMap((r) => r.formatos.filter((f) => f.formato === formato).map((f) => f.id));
        for (const lote of emLotes(ids)) {
          exigir('gravar formato', await db.from('videos').update({ formato }).in('id', lote));
        }
      }
    },
    async videosSemSnapshot(dia, publicadoDesde, quantos) {
      const linhas = exigir(
        'ler vídeos sem foto',
        await db.rpc('videos_sem_snapshot', { p_dia: dia, p_desde: publicadoDesde, p_quantos: quantos }),
      ) as { id: string }[] | null;
      return (linhas ?? []).map((l) => l.id);
    },
    async marcarIndisponiveis(ids) {
      for (const lote of emLotes(ids)) {
        exigir('marcar indisponíveis', await db.from('videos').update({ indisponivel: true }).in('id', lote));
      }
    },
    async videosSemIdioma(quantos) {
      const linhas = exigir(
        'ler vídeos sem idioma',
        await db.from('videos').select('id').is('portugues', null).eq('indisponivel', false).limit(quantos),
      );
      return (linhas ?? []).map((l) => l.id as string);
    },
    async gravarIdiomas(videos) {
      for (const portugues of [true, false]) {
        const ids = videos.filter((v) => ehPortugues(v.idioma, v.titulo, v.descricao) === portugues).map((v) => v.id);
        for (const lote of emLotes(ids)) {
          exigir('gravar idioma', await db.from('videos').update({ portugues }).in('id', lote));
        }
      }
    },
    async consumoDoDia() {
      const linhas = exigir(
        'ler consumo',
        await db.from('api_usage').select('unidades').eq('dia', diaDaCota(Date.now())).neq('metodo', 'search'),
      );
      return (linhas ?? []).reduce((soma, l) => soma + (l.unidades as number), 0);
    },
    async calcularTemas(dia) {
      return exigir('calcular temas', await db.rpc('calcular_temas', { p_dia: dia })) as number;
    },
  };
}
