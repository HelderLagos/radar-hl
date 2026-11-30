/** Motor, API, cache e cota juntos, trocando só a rede e o disco. */
import { describe, expect, it } from 'vitest';
import { criarCache, type Armazem } from './cache';
import { criarRegistro, lerConsumo } from './consumo';
import { criarMotor, VALIDADE_VIDEO_MS } from './motor';
import { criarApi } from './youtube/api';

const AGORA = Date.parse('2026-11-30T12:00:00Z');

function memoria(): Armazem & { dados: Record<string, unknown> } {
  const dados: Record<string, unknown> = {};
  return {
    dados,
    get: async (chaves) =>
      structuredClone(
        Object.fromEntries((chaves ?? Object.keys(dados)).filter((c) => c in dados).map((c) => [c, dados[c]])),
      ),
    set: async (itens) => void Object.assign(dados, structuredClone(itens)),
    remove: async (chaves) => chaves.forEach((c) => delete dados[c]),
  };
}

const id = (nome: string) => nome.padEnd(11, '_');

interface Falso {
  views: number;
  duracao?: string;
}

/** Imita `videos` e `playlistItems` da Data API. */
function cenario(videos: Record<string, Falso>, playlists: Record<string, string[]>, chave = 'chave-de-teste') {
  const chamadas: { metodo: string; parametros: URLSearchParams }[] = [];
  const buscar = (async (entrada: string) => {
    const url = new URL(entrada);
    const metodo = url.pathname.split('/').pop()!;
    chamadas.push({ metodo, parametros: url.searchParams });
    if (metodo === 'playlistItems') {
      const lista = playlists[url.searchParams.get('playlistId')!];
      if (!lista) {
        return Response.json(
          { error: { message: 'não existe', errors: [{ reason: 'playlistNotFound' }] } },
          { status: 404 },
        );
      }
      return Response.json({ items: lista.map((videoId) => ({ contentDetails: { videoId } })) });
    }
    const pedidos = url.searchParams.get('id')!.split(',');
    return Response.json({
      items: pedidos
        .filter((i) => videos[i])
        .map((i) => ({
          id: i,
          snippet: { title: 'Título', channelId: 'UCcanal', publishedAt: '2026-11-30T02:00:00Z' },
          statistics: { viewCount: String(videos[i]!.views), likeCount: '10' },
          contentDetails: { duration: videos[i]!.duracao ?? 'PT10M' },
        })),
    });
  }) as unknown as typeof fetch;

  let relogio = AGORA;
  const armazem = memoria();
  const api = criarApi({ buscar, chave: async () => chave, registrarConsumo: criarRegistro(armazem, () => relogio) });
  return {
    chamadas,
    armazem,
    motor: criarMotor(api, criarCache(armazem, () => relogio), () => relogio),
    avancar: (ms: number) => (relogio += ms),
  };
}

const longos = ['l1', 'l2', 'l3', 'l4', 'l5'].map(id);
const base: Record<string, Falso> = Object.fromEntries(longos.map((i, n) => [i, { views: 100 + n * 10 }]));

describe('motor', () => {
  it('calcula o card pela mediana do formato e registra a cota', async () => {
    const alvo = id('alvo');
    const t = cenario({ ...base, [alvo]: { views: 1200 } }, { UULFcanal: longos });
    const card = await t.motor.card(alvo, false);

    expect(card.formato).toBe('longo');
    expect(card.base).toMatchObject({ mediana: 120, amostra: 5 });
    expect(card.outlier).toBe(10);
    expect(card.vph).toBe(120);
    expect((await lerConsumo(t.armazem, AGORA)).total).toBe(3);
  });

  it('usa o cache e renova só o que venceu', async () => {
    const alvo = id('alvo');
    const t = cenario({ ...base, [alvo]: { views: 1200 } }, { UULFcanal: longos });
    await t.motor.card(alvo, false);
    await t.motor.card(alvo, false);
    expect(t.chamadas).toHaveLength(3);

    t.avancar(VALIDADE_VIDEO_MS + 1);
    await t.motor.card(alvo, false);
    expect(t.chamadas.map((c) => c.metodo).slice(3)).toEqual(['videos']);
  });

  it('não repete a régua quando dois pedidos chegam juntos', async () => {
    const [a, b] = [id('a'), id('b')];
    const t = cenario({ ...base, [a]: { views: 600 }, [b]: { views: 700 } }, { UULFcanal: longos });
    await Promise.all([t.motor.card(a, false), t.motor.card(b, false)]);
    expect(t.chamadas.filter((c) => c.metodo === 'playlistItems')).toHaveLength(1);
  });

  it('manda os vídeos em lotes de 50', async () => {
    const muitos = Array.from({ length: 120 }, (_, i) => id(`v${i}`));
    const t = cenario(
      { ...base, ...Object.fromEntries(muitos.map((i) => [i, { views: 1000 }])) },
      { UULFcanal: longos },
    );
    const selos = await t.motor.selos(
      muitos.map((i) => ({ id: i, short: false })),
      3,
    );
    expect(Object.keys(selos)).toHaveLength(120);
    const lotes = t.chamadas.filter((c) => c.metodo === 'videos').map((c) => c.parametros.get('id')!.split(',').length);
    expect(lotes).toEqual([50, 50, 20, 5]);
  });

  it('só dá selo a partir do limite e com amostra suficiente', async () => {
    const [forte, fraco] = [id('forte'), id('fraco')];
    const videos = { ...base, [forte]: { views: 480 }, [fraco]: { views: 200 } };
    const pedidos = [forte, fraco].map((i) => ({ id: i, short: false }));

    const cheio = cenario(videos, { UULFcanal: longos });
    expect(Object.keys(await cheio.motor.selos(pedidos, 3))).toEqual([forte]);

    const poucos = cenario(videos, { UULFcanal: longos.slice(0, 4) });
    expect(await poucos.motor.selos(pedidos, 0)).toEqual({});
  });

  it('compara vídeo curto com a lista em que ele aparece', async () => {
    const curtos = ['s1', 's2', 's3', 's4', 's5'].map(id);
    const alvo = id('alvo');
    const videos = {
      ...base,
      ...Object.fromEntries(curtos.map((i) => [i, { views: 1000, duracao: 'PT30S' }])),
      [alvo]: { views: 240, duracao: 'PT2M' },
    };
    const t = cenario(videos, { UUSHcanal: curtos, UULFcanal: [alvo, ...longos] });
    const card = await t.motor.card(alvo, false);
    expect(card.formato).toBe('longo');
    expect(card.base.amostra).toBe(6);
  });

  it('separa por duração quando a lista por formato não existe', async () => {
    const curto = id('curto');
    const alvo = id('alvo');
    const videos = { ...base, [curto]: { views: 9999, duracao: 'PT20S' }, [alvo]: { views: 1200 } };
    const t = cenario(videos, { UUcanal: [curto, ...longos] });
    const card = await t.motor.card(alvo, false);
    expect(card.base).toMatchObject({ mediana: 120, amostra: 5 });
  });

  it('falha com motivo claro sem chave e com vídeo inexistente', async () => {
    const semChave = cenario(base, {}, '');
    await expect(semChave.motor.card(longos[0]!, false)).rejects.toMatchObject({ codigo: 'sem_chave' });
    expect(semChave.chamadas).toHaveLength(0);

    await expect(cenario(base, {}).motor.card(id('sumido'), false)).rejects.toMatchObject({
      codigo: 'nao_encontrado',
    });
  });
});
