/** Leitura e gravação do painel e da extensão, protegida pelo token pessoal. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { diaDaCota } from '../../../apps/extension/lib/consumo.ts';
import { pedidoRadar, type PedidoRadar } from '../../../apps/extension/lib/pedidos.ts';
import { exigir } from '../_shared/repositorio.ts';
import { banco, responder, servir } from '../_shared/servidor.ts';

const diasAtras = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString();

async function atender(db: SupabaseClient, p: PedidoRadar): Promise<unknown> {
  switch (p.acao) {
    case 'temas': {
      const ultimo = exigir('último dia', await db.from('topics').select('data').order('data', { ascending: false }).limit(1));
      const data = ultimo?.[0]?.data as string | undefined;
      if (!data) return { data: null, temas: [] };
      const temas =
        exigir(
          'ler temas',
          await db.from('topics').select('*').eq('data', data).order('nota_sinal_cruzado', { ascending: false }).limit(10),
        ) ?? [];
      if (!temas.length) return { data, temas: [] };
      const inicio = new Date(Date.parse(data) - 6 * 86_400_000).toISOString().slice(0, 10);
      const curva =
        exigir(
          'ler curva',
          await db.from('topics').select('tema, data, nota_sinal_cruzado').gte('data', inicio).in('tema', temas.map((t) => t.tema)).order('data'),
        ) ?? [];
      const ids = temas.flatMap((t) => t.videos_exemplo as string[]);
      const videos = ids.length ? (exigir('ler exemplos', await db.from('videos_metricas').select('*').in('id', ids)) ?? []) : [];
      return {
        data,
        temas: temas.map((t) => ({
          tema: t.tema,
          nota: t.nota_sinal_cruzado,
          motivo: t.motivo,
          fontes: t.fontes,
          curva: curva.filter((c) => c.tema === t.tema).map((c) => ({ data: c.data, nota: c.nota_sinal_cruzado })),
          videos: (t.videos_exemplo as string[]).flatMap((id) => videos.find((v) => v.id === id) ?? []),
        })),
      };
    }
    case 'outliers': {
      const limites = exigir('ler limites', await db.from('settings').select('valor').eq('chave', 'limites'));
      let consulta = db
        .from('videos_metricas')
        .select('*')
        .gte('outlier', 3)
        .gte('views', Number(limites?.[0]?.valor?.views_minimas ?? 10_000))
        .or('portugues.is.false,monitorado.is.true')
        .gte('publicado_em', diasAtras(p.dias))
        .order('outlier', { ascending: false })
        .limit(60);
      if (p.formato) consulta = consulta.eq('formato', p.formato);
      if (p.nicho) {
        const palavras = exigir('ler nicho', await db.from('keywords').select('termo').eq('nicho', p.nicho)) ?? [];
        consulta = consulta.overlaps('termos', palavras.map((k) => k.termo));
      }
      if (p.inscritos === 'ate10k') consulta = consulta.lte('inscritos', 10_000);
      if (p.inscritos === 'de10a100k') consulta = consulta.gt('inscritos', 10_000).lte('inscritos', 100_000);
      if (p.inscritos === 'acima100k') consulta = consulta.gt('inscritos', 100_000);
      return exigir('ler outliers', await consulta);
    }
    case 'concorrentes': {
      const canais = exigir('ler canais', await db.from('channels').select('*').eq('monitorado', true).order('titulo').limit(200)) ?? [];
      return await Promise.all(
        canais.map(async (c) => {
          const base = () => db.from('videos_metricas').select('*').eq('channel_id', c.id);
          const ultimo = exigir('último vídeo', await base().order('publicado_em', { ascending: false }).limit(1));
          const maior = exigir(
            'maior outlier',
            await base().gte('publicado_em', diasAtras(30)).not('outlier', 'is', null).order('outlier', { ascending: false }).limit(1),
          );
          return { ...c, ultimo: ultimo?.[0] ?? null, maior: maior?.[0] ?? null };
        }),
      );
    }
    case 'canal': {
      const linhas = exigir('ler canal', await db.from('channels').select('monitorado').eq('id', p.id));
      return { monitorado: Boolean(linhas?.[0]?.monitorado) };
    }
    case 'monitorar': {
      const linha: Record<string, unknown> = { id: p.id, titulo: p.titulo, monitorado: p.monitorado, regua_em: null };
      if (p.nicho !== undefined) linha.nicho = p.nicho;
      exigir('monitorar', await db.from('channels').upsert(linha));
      return { monitorado: p.monitorado };
    }
    case 'salvos':
      return exigir('ler salvos', await db.from('saved_items').select('*').order('salvo_em', { ascending: false }).limit(500));
    case 'salvar': {
      const { salvoEm, ...item } = p.item;
      exigir('salvar', await db.from('saved_items').upsert({ ...item, salvo_em: salvoEm }));
      return null;
    }
    case 'remover':
      exigir('remover', await db.from('saved_items').delete().match({ tipo: p.tipo, referencia: p.referencia }));
      return null;
    case 'salvo': {
      const linhas = exigir(
        'conferir salvo',
        await db.from('saved_items').select('referencia').match({ tipo: p.tipo, referencia: p.referencia }),
      );
      return (linhas ?? []).length > 0;
    }
    case 'pesos': {
      const linhas = exigir('ler pesos', await db.from('settings').select('valor').eq('chave', 'pesos'));
      return linhas?.[0]?.valor ?? null;
    }
    case 'gravarPesos':
      exigir('gravar pesos', await db.from('settings').upsert({ chave: 'pesos', valor: p.pesos }));
      return null;
    case 'palavras':
      return exigir(
        'ler palavras',
        await db.from('keywords').select('termo, nicho, ativo, busca:termo_busca').order('id'),
      );
    case 'gravarPalavra':
      exigir(
        'gravar palavra',
        await db
          .from('keywords')
          .upsert({ termo: p.termo, nicho: p.nicho, termo_busca: p.busca, ativo: p.ativo }, { onConflict: 'termo' }),
      );
      return null;
    case 'removerPalavra':
      exigir('remover palavra', await db.from('keywords').delete().eq('termo', p.termo));
      return null;
    case 'estado': {
      const rodada = exigir(
        'ler rodada',
        await db.from('collection_runs').select('*').eq('etapa', 'ultima_rodada').order('concluida_em', { ascending: false }).limit(1),
      );
      const consumo = exigir('ler consumo', await db.from('api_usage').select('metodo, unidades').eq('dia', diaDaCota(Date.now())));
      return { ultimaRodada: rodada?.[0] ?? null, consumo };
    }
  }
}

servir(async (pedido) => {
  const lido = pedidoRadar.safeParse(await pedido.json().catch(() => null));
  if (!lido.success) return responder({ erro: 'Pedido não reconhecido.' }, 400);
  return responder({ valor: await atender(banco(), lido.data) });
});
