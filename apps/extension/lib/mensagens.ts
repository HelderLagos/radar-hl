/** Ponte entre a página do YouTube e o service worker, único lugar que conhece a chave. */
import { browser } from 'wxt/browser';
import type { Pedido, Respostas, Resultado } from './tipos';

export async function pedir<P extends Pedido>(pedido: P): Promise<Resultado<Respostas[P['tipo']]>> {
  try {
    const resposta: unknown = await browser.runtime.sendMessage(pedido);
    if (resposta) return resposta as Resultado<Respostas[P['tipo']]>;
  } catch {
    // Acontece quando a extensão é recarregada com a página ainda aberta.
  }
  return {
    ok: false,
    falha: { codigo: 'inesperado', mensagem: 'A extensão foi atualizada. Recarregue a página.' },
  };
}
