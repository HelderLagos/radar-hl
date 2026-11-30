/**
 * Fontes fora da Data API. O autocomplete é um endereço não oficial e pode mudar sem aviso;
 * o RSS é público. Falhas aqui nunca derrubam a coleta: quem chama trata `null`.
 */

/** IDs dos vídeos recentes de um canal, pelo RSS. Não gasta cota. */
export async function videosDoRss(canalId: string, buscar: typeof fetch): Promise<string[] | null> {
  try {
    const resposta = await buscar(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(canalId)}`,
      { signal: AbortSignal.timeout(8_000) },
    );
    if (!resposta.ok) return null;
    const xml = await resposta.text();
    return [...xml.matchAll(/<yt:videoId>([\w-]{11})<\/yt:videoId>/g)].map((m) => m[1]!);
  } catch {
    return null;
  }
}

/** Sugestões que o YouTube mostra nos EUA para o termo agora. */
export async function sugestoes(termo: string, buscar: typeof fetch): Promise<string[] | null> {
  const url = new URL('https://suggestqueries.google.com/complete/search');
  url.search = new URLSearchParams({ client: 'firefox', ds: 'yt', hl: 'en', gl: 'us', q: termo }).toString();
  try {
    const resposta = await buscar(url.toString(), { signal: AbortSignal.timeout(8_000) });
    if (!resposta.ok) return null;
    // A resposta pode vir em Latin-1; o cabeçalho diz qual é.
    const conjunto = /charset=([\w-]+)/i.exec(resposta.headers.get('content-type') ?? '')?.[1] ?? 'utf-8';
    const corpo: unknown = JSON.parse(new TextDecoder(conjunto).decode(await resposta.arrayBuffer()));
    const lista = Array.isArray(corpo) ? corpo[1] : null;
    return Array.isArray(lista) ? lista.filter((item): item is string => typeof item === 'string') : null;
  } catch {
    return null;
  }
}
