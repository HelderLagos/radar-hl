/**
 * Tudo o que depende de comportamento não documentado do YouTube fica aqui,
 * porque pode mudar sem aviso. Quem usa precisa tratar a ausência.
 */
import type { Formato } from '../formulas.ts';
import { ErroRadar } from './falhas.ts';

/**
 * Playlists automáticas por formato: `UC...` vira `UULF...` (longos) ou `UUSH...` (Shorts).
 * Se pararem de existir, o motor usa a playlist oficial de envios e separa por duração.
 */
export function playlistPorFormato(canalId: string, formato: Formato): string | null {
  if (!canalId.startsWith('UC')) return null;
  return `${formato === 'longo' ? 'UULF' : 'UUSH'}${canalId.slice(2)}`;
}

/** Playlist de envios do canal, com todos os formatos misturados. */
export function playlistDeEnvios(canalId: string): string {
  return `UU${canalId.slice(2)}`;
}

const RESOLUCOES = [
  { arquivo: 'maxresdefault', rotulo: '1280x720' },
  { arquivo: 'sddefault', rotulo: '640x480' },
  { arquivo: 'hqdefault', rotulo: '480x360' },
] as const;

/** A maior capa disponível. Nem todo vídeo tem `maxresdefault`, que então responde 404. */
export async function melhorCapa(id: string, buscar: typeof fetch): Promise<{ url: string; resolucao: string }> {
  for (const { arquivo, rotulo } of RESOLUCOES) {
    const url = `https://i.ytimg.com/vi/${id}/${arquivo}.jpg`;
    let resposta: Response;
    try {
      resposta = await buscar(url, { method: 'HEAD', signal: AbortSignal.timeout(8_000) });
    } catch {
      throw new ErroRadar('rede', 'Não deu para acessar a capa. Confira a conexão.');
    }
    if (resposta.ok) return { url, resolucao: rotulo };
  }
  throw new ErroRadar('nao_encontrado', 'Este vídeo não tem capa disponível.');
}
