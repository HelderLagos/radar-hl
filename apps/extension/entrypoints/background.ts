import { browser } from 'wxt/browser';
import { criarCache, type Armazem } from '../lib/cache';
import { lerConfiguracoes } from '../lib/configuracoes';
import { criarRegistro } from '../lib/consumo';
import { criarMotor } from '../lib/motor';
import { alternarSalvo, chamarRadar, estaSalvo, migrarSalvos } from '../lib/radar';
import { pedido, type Pedido, type Respostas, type Resultado } from '../lib/tipos';
import { criarApi } from '../lib/youtube/api';
import { comoFalha, ErroRadar } from '../lib/youtube/falhas';
import { melhorCapa } from '../lib/youtube/nao-oficial';

export default defineBackground(() => {
  const armazem: Armazem = browser.storage.local;
  // A chave de API fica fora do alcance dos scripts que rodam dentro do YouTube.
  browser.storage.local
    .setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' })
    ?.catch((causa: unknown) => console.warn('Radar HL: não deu para restringir o armazenamento.', causa));

  const cache = criarCache(armazem, Date.now);
  const api = criarApi({
    buscar: (...args) => fetch(...args),
    chave: async () => (await lerConfiguracoes(armazem)).chaveYoutube,
    registrarConsumo: criarRegistro(armazem, Date.now),
  });
  const motor = criarMotor(api, cache, Date.now);
  cache.limparVencidos().catch((causa: unknown) => console.warn('Radar HL: limpeza do cache falhou.', causa));

  migrarSalvos(armazem).catch((causa: unknown) => console.warn('Radar HL: itens salvos ainda não enviados.', causa));

  const acoes: { [T in Pedido['tipo']]: (p: Extract<Pedido, { tipo: T }>) => Promise<Respostas[T]> } = {
    card: async ({ id, short }) => {
      const [card, { seloDestaqueEm }] = await Promise.all([motor.card(id, short), lerConfiguracoes(armazem)]);
      return { ...card, destaqueEm: seloDestaqueEm };
    },
    selos: async ({ videos }) => {
      const { selosAtivos, seloAPartirDe, seloDestaqueEm } = await lerConfiguracoes(armazem);
      return {
        selos: selosAtivos ? await motor.selos(videos, seloAPartirDe) : {},
        destaqueEm: seloDestaqueEm,
      };
    },
    baixarCapa: async ({ id }) => {
      const { url, resolucao } = await melhorCapa(id, fetch);
      try {
        await browser.downloads.download({ url, filename: `radar-hl-capa-${id}.jpg` });
      } catch (causa) {
        throw new ErroRadar('inesperado', `O Chrome não iniciou o download: ${String(causa)}`);
      }
      return { resolucao };
    },
    estaSalvo: ({ id }) => estaSalvo(armazem, 'video', id),
    alternarSalvo: ({ item }) => alternarSalvo(armazem, item),
    paginaDoCanal: async ({ canal }) => {
      const dados = await motor.canal(canal);
      // Sem banco o card continua mostrando os números, só não dá para monitorar.
      let monitorado: boolean | null = null;
      let avisoDoBanco: string | null = null;
      try {
        monitorado = (await chamarRadar(armazem, { acao: 'canal', id: dados.id })).monitorado;
      } catch (causa) {
        avisoDoBanco = comoFalha(causa).mensagem;
      }
      return { ...dados, monitorado, avisoDoBanco };
    },
    monitorar: async ({ id, titulo, monitorado }) =>
      (await chamarRadar(armazem, { acao: 'monitorar', id, titulo, monitorado })).monitorado,
    abrirPainel: async () => {
      await browser.tabs.create({ url: browser.runtime.getURL('/dashboard.html') + '#/configuracoes' });
      return null;
    },
    testarChave: async () => {
      // Consulta direta, sem cache: um vídeo público e antigo, custo de 1 unidade.
      await api.videos(['jNQXAC9IVRw']);
      return null;
    },
    limparCache: () => cache.limparTudo(),
  };

  async function atender(mensagem: unknown): Promise<Resultado<unknown>> {
    const lido = pedido.safeParse(mensagem);
    if (!lido.success) {
      return { ok: false, falha: { codigo: 'inesperado', mensagem: 'Pedido não reconhecido.' } };
    }
    try {
      const acao = acoes[lido.data.tipo] as (p: Pedido) => Promise<unknown>;
      return { ok: true, valor: await acao(lido.data) };
    } catch (causa) {
      return { ok: false, falha: comoFalha(causa) };
    }
  }

  // sendResponse com `return true` funciona em todas as versões do Chrome.
  browser.runtime.onMessage.addListener((mensagem: unknown, remetente, responder) => {
    if (remetente.id !== browser.runtime.id) return false;
    void atender(mensagem).then(responder);
    return true;
  });
});
