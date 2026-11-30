/** Selo de outlier nas capas da home, da busca, do canal e dos sugeridos. */
import { multiplicador, numero } from '../../lib/formatar';
import { pedir } from '../../lib/mensagens';
import { videoDoLink } from '../../lib/pagina';
import type { Falha, Selo } from '../../lib/tipos';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';

const LINKS = 'a[href^="/watch?"], a[href^="/shorts/"]';
const IMAGEM_DE_CAPA = 'img, yt-image, yt-thumbnail-view-model';
const MARCA = 'data-radar-selo';
/** Quanto além da tela já vale pedir, para o selo chegar antes da rolagem. */
const MARGEM_PX = 600;
const LOTE = 50;
/** Links com imagem menor que isto são ícones dentro de texto, não capas. */
const CAPA_MINIMA = { largura: 90, altura: 50 };
const VALIDADE_MS = 30 * 60_000;
const PAUSA_APOS_FALHA_MS = 60_000;

export function iniciarSelos(ctx: ContentScriptContext): void {
  const conhecidos = new Map<string, { selo: Selo | null; ate: number }>();
  const emVoo = new Set<string>();
  let destaqueEm = 10;
  let pausadoAte = 0;
  let agendado = false;
  let avisou = false;

  const agendar = () => {
    if (agendado || ctx.isInvalid) return;
    agendado = true;
    ctx.setTimeout(() => {
      agendado = false;
      varrer();
    }, 350);
  };

  function desenhar(link: HTMLAnchorElement, id: string, selo: Selo | null): void {
    const atual = link.querySelector<HTMLElement>(`:scope > [${MARCA}]`);
    // O YouTube reaproveita os elementos: um selo de outro vídeo precisa sair.
    const marca = selo ? `${id}:${selo.outlier}` : '';
    if (atual?.getAttribute(MARCA) === marca) return;
    atual?.remove();
    if (!selo) return;

    const estilo = getComputedStyle(link);
    if (estilo.position === 'static') link.style.position = 'relative';
    if (estilo.display === 'inline') link.style.display = 'block';

    const elemento = document.createElement('span');
    elemento.setAttribute(MARCA, marca);
    elemento.textContent = `${multiplicador(selo.outlier)}  |  ${numero(selo.vph)}/h`;
    elemento.title = 'Radar HL: vezes a mediana do canal, e views por hora';
    const borda = selo.outlier >= destaqueEm ? '#e8174a' : 'transparent';
    elemento.style.cssText = [
      'position:absolute',
      'top:6px',
      'left:6px',
      'z-index:30',
      'pointer-events:none',
      'white-space:pre',
      'padding:3px 8px',
      'border-radius:999px',
      `border:2px solid ${borda}`,
      'background:#000',
      'color:#f5f5f5',
      'font:700 12px/16px Helvetica,"Helvetica Neue",Arial,sans-serif',
    ].join(';');
    link.append(elemento);
  }

  function avisar(falha: Falha): void {
    console.warn(`Radar HL: ${falha.mensagem}`);
    if (avisou || !['sem_chave', 'chave_recusada', 'cota_esgotada'].includes(falha.codigo)) return;
    avisou = true;
    const aviso = document.createElement('button');
    aviso.type = 'button';
    aviso.textContent = `Radar HL: ${falha.mensagem} Clique para abrir as Configurações.`;
    aviso.style.cssText =
      'position:fixed;left:16px;bottom:16px;z-index:9999;max-width:340px;text-align:left;cursor:pointer;' +
      'padding:12px 14px;background:#0b0b10;color:#f5f5f5;border:1px solid #e8174a;' +
      'font:13px/1.4 Helvetica,"Helvetica Neue",Arial,sans-serif';
    aviso.addEventListener('click', () => {
      aviso.remove();
      void pedir({ tipo: 'abrirPainel' });
    });
    document.body.append(aviso);
    ctx.setTimeout(() => aviso.remove(), 15_000);
  }

  async function buscar(videos: { id: string; short: boolean }[]): Promise<void> {
    for (const { id } of videos) emVoo.add(id);
    const resposta = await pedir({ tipo: 'selos', videos });
    for (const { id } of videos) emVoo.delete(id);
    if (ctx.isInvalid) return;
    if (!resposta.ok) {
      pausadoAte = Date.now() + PAUSA_APOS_FALHA_MS;
      avisar(resposta.falha);
      ctx.setTimeout(agendar, PAUSA_APOS_FALHA_MS);
      return;
    }
    destaqueEm = resposta.valor.destaqueEm;
    const ate = Date.now() + VALIDADE_MS;
    for (const { id } of videos) conhecidos.set(id, { selo: resposta.valor.selos[id] ?? null, ate });
    agendar();
  }

  function varrer(): void {
    const faltam = new Map<string, { id: string; short: boolean }>();
    for (const link of document.querySelectorAll<HTMLAnchorElement>(LINKS)) {
      // Só links de capa: os de título e os controles do player não têm imagem.
      if (!link.querySelector(IMAGEM_DE_CAPA) || link.closest('#movie_player')) continue;
      const video = videoDoLink(link.getAttribute('href') ?? '');
      const caixa = link.getBoundingClientRect();
      // Caixa zerada é um elemento escondido ou ainda sem layout: decide na próxima varredura.
      const pequeno = caixa.width > 0 && (caixa.width < CAPA_MINIMA.largura || caixa.height < CAPA_MINIMA.altura);
      if (!video || pequeno) {
        desenhar(link, '', null);
        continue;
      }
      const sabido = conhecidos.get(video.id);
      if (sabido && sabido.ate > Date.now()) {
        desenhar(link, video.id, sabido.selo);
        continue;
      }
      desenhar(link, video.id, null);
      if (emVoo.has(video.id) || Date.now() < pausadoAte) continue;
      const perto = caixa.width > 0 && caixa.bottom > -MARGEM_PX && caixa.top < innerHeight + MARGEM_PX;
      if (perto) faltam.set(video.id, video);
    }
    const fila = [...faltam.values()];
    for (let i = 0; i < fila.length; i += LOTE) void buscar(fila.slice(i, i + LOTE));
  }

  const observador = new MutationObserver(agendar);
  observador.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
  ctx.onInvalidated(() => observador.disconnect());
  ctx.addEventListener(window, 'scroll', agendar, { passive: true, capture: true });
  ctx.addEventListener(window, 'resize', agendar, { passive: true });
  agendar();
}
