/** Uma rodada da coleta diária, chamada pelo pg_cron ou pelo botão "Coletar agora". */
import { diaDaCota } from '../../../apps/extension/lib/consumo.ts';
import { criarApi } from '../../../apps/extension/lib/youtube/api.ts';
import { coletar } from '../_shared/coleta.ts';
import { criarRepositorio, exigir } from '../_shared/repositorio.ts';
import { ambiente, banco, responder, servir } from '../_shared/servidor.ts';

/** Abaixo do limite de execução do plano gratuito, com folga para fechar a rodada. */
const TEMPO_MAXIMO_MS = 100_000;

servir(async () => {
  const db = banco();
  const api = criarApi({
    buscar: (...args) => fetch(...args),
    chave: async () => ambiente('YOUTUBE_API_KEY'),
    registrarConsumo: async (metodo, unidades) => {
      exigir(
        'registrar consumo',
        await db.rpc('registrar_consumo', { p_dia: diaDaCota(Date.now()), p_metodo: metodo, p_unidades: unidades }),
      );
    },
  });
  const resumo = await coletar({
    api,
    repo: criarRepositorio(db),
    buscar: (...args) => fetch(...args),
    agora: Date.now,
    tempoMaximoMs: TEMPO_MAXIMO_MS,
  });
  return responder(resumo);
});
