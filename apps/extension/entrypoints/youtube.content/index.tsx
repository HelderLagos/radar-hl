import { createRoot, type Root } from 'react-dom/client';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { videoAberto } from '../../lib/pagina';
import { Card } from './Card';
import estilos from './card.css?inline';
import { iniciarSelos } from './selos';

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  main(ctx) {
    iniciarSelos(ctx);
    iniciarCard(ctx);
  },
});

/** Mantém um card acima da descrição enquanto houver um vídeo aberto, sobrevivendo à navegação interna. */
function iniciarCard(ctx: ContentScriptContext): void {
  let montado: { id: string; host: HTMLElement; raiz: Root } | null = null;
  let agendado = false;

  const desmontar = () => {
    montado?.raiz.unmount();
    montado?.host.remove();
    montado = null;
  };

  const sincronizar = () => {
    const id = videoAberto(location.href);
    if (montado && montado.id !== id) desmontar();
    if (!id) return;
    // `bottom-row` é o bloco da descrição.
    const descricao = document.querySelector('ytd-watch-metadata #bottom-row');
    if (!descricao) return;

    if (!montado) {
      const host = document.createElement('radar-hl-card');
      const sombra = host.attachShadow({ mode: 'open' });
      const folha = new CSSStyleSheet();
      folha.replaceSync(estilos);
      sombra.adoptedStyleSheets = [folha];
      const conteudo = document.createElement('div');
      sombra.append(conteudo);
      const raiz = createRoot(conteudo);
      montado = { id, host, raiz };
      raiz.render(<Card key={id} id={id} short={false} />);
    }
    const tema = document.documentElement.hasAttribute('dark') ? 'escuro' : 'claro';
    if (montado.host.dataset.tema !== tema) montado.host.dataset.tema = tema;
    if (montado.host.nextElementSibling !== descricao) descricao.before(montado.host);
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
