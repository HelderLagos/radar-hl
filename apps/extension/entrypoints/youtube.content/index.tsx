import type { ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { canalAberto, videoAberto } from '../../lib/pagina';
import { Card } from './Card';
import { CardDoCanal } from './CardDoCanal';
import estilos from './card.css?inline';
import { iniciarSelos } from './selos';

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  main(ctx) {
    iniciarSelos(ctx);
    iniciarCard(ctx);
  },
});

interface Alvo {
  /** Identifica o que está aberto: mudou, o card é refeito. */
  chave: string;
  /** Seletor do elemento antes do qual o card entra. */
  antesDe: string;
  conteudo: () => ReactNode;
}

function alvoAtual(): Alvo | null {
  const id = videoAberto(location.href);
  // `bottom-row` é o bloco da descrição.
  if (id) {
    return { chave: id, antesDe: 'ytd-watch-metadata #bottom-row', conteudo: () => <Card key={id} id={id} short={false} /> };
  }
  const canal = canalAberto(location.href);
  if (!canal) return null;
  const chave = 'id' in canal ? canal.id : canal.apelido;
  return {
    chave,
    // Abas e grade do canal: o card fica logo acima, depois do cabeçalho.
    antesDe: 'ytd-browse[page-subtype="channels"]:not([hidden]) ytd-two-column-browse-results-renderer',
    conteudo: () => <CardDoCanal key={chave} canal={canal} />,
  };
}

/** Mantém o card do vídeo ou do canal aberto, sobrevivendo à navegação interna. */
function iniciarCard(ctx: ContentScriptContext): void {
  let montado: { chave: string; host: HTMLElement; raiz: Root } | null = null;
  let agendado = false;

  const desmontar = () => {
    montado?.raiz.unmount();
    montado?.host.remove();
    montado = null;
  };

  const sincronizar = () => {
    const alvo = alvoAtual();
    if (montado && montado.chave !== alvo?.chave) desmontar();
    if (!alvo) return;
    const referencia = document.querySelector(alvo.antesDe);
    if (!referencia) return;

    if (!montado) {
      const host = document.createElement('radar-hl-card');
      const sombra = host.attachShadow({ mode: 'open' });
      const folha = new CSSStyleSheet();
      folha.replaceSync(estilos);
      sombra.adoptedStyleSheets = [folha];
      const conteudo = document.createElement('div');
      sombra.append(conteudo);
      const raiz = createRoot(conteudo);
      montado = { chave: alvo.chave, host, raiz };
      raiz.render(alvo.conteudo());
    }
    const tema = document.documentElement.hasAttribute('dark') ? 'escuro' : 'claro';
    if (montado.host.dataset.tema !== tema) montado.host.dataset.tema = tema;
    if (montado.host.nextElementSibling !== referencia) referencia.before(montado.host);
  };

  const agendar = () => {
    if (agendado || ctx.isInvalid) return;
    agendado = true;
    ctx.setTimeout(() => {
      agendado = false;
      sincronizar();
    }, 150);
  };

  const paginas = new MutationObserver(agendar);
  paginas.observe(document.body, { childList: true, subtree: true });
  const tema = new MutationObserver(agendar);
  tema.observe(document.documentElement, { attributes: true, attributeFilter: ['dark'] });
  ctx.addEventListener(window, 'wxt:locationchange', agendar);
  ctx.addEventListener(document as unknown as Window, 'yt-navigate-finish' as 'load', agendar);
  ctx.onInvalidated(() => {
    paginas.disconnect();
    tema.disconnect();
    desmontar();
  });
  agendar();
}
