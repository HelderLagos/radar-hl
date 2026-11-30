/** Leitura dos endereços do YouTube. */
import { idDeVideo, refDeCanal, type Pedido, type RefDeCanal } from './tipos';

type PedidoDeVideo = Extract<Pedido, { tipo: 'selos' }>['videos'][number];

/** Vídeo apontado por um link de capa. Mixes (rádio) não são um vídeo só e ficam de fora. */
export function videoDoLink(href: string): PedidoDeVideo | null {
  let url: URL;
  try {
    url = new URL(href, 'https://www.youtube.com');
  } catch {
    return null;
  }
  if (url.hostname !== 'www.youtube.com') return null;
  const short = url.pathname.startsWith('/shorts/');
  if (!short && url.pathname !== '/watch') return null;
  if (url.searchParams.has('start_radio') || url.searchParams.get('list')?.startsWith('RD')) return null;
  const id = idDeVideo.safeParse(short ? url.pathname.split('/')[2] : url.searchParams.get('v'));
  return id.success ? { id: id.data, short } : null;
}

/** ID do vídeo aberto na página `/watch`. */
export function videoAberto(endereco: string): string | null {
  const url = new URL(endereco);
  if (url.pathname !== '/watch') return null;
  const id = idDeVideo.safeParse(url.searchParams.get('v'));
  return id.success ? id.data : null;
}

/** Canal da página aberta, em qualquer aba dele. */
export function canalAberto(endereco: string): RefDeCanal | null {
  const [, primeiro = '', segundo = ''] = new URL(endereco).pathname.split('/');
  let candidato: unknown = null;
  if (primeiro === 'channel') candidato = { id: segundo };
  else if (primeiro.startsWith('@')) {
    try {
      candidato = { apelido: decodeURIComponent(primeiro) };
    } catch {
      return null;
    }
  }
  const lido = refDeCanal.safeParse(candidato);
  return lido.success ? lido.data : null;
}
