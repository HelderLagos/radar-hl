/** Autorização e respostas comuns às Edge Functions. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-radar-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const responder = (corpo: unknown, status = 200) => Response.json(corpo, { status, headers: CORS });

async function resumo(texto: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)));
}

/** Compara resumos de mesmo tamanho em tempo constante. */
export async function tokenValido(recebido: string | null, esperado: string): Promise<boolean> {
  if (!recebido || esperado.length < 32) return false;
  const [a, b] = await Promise.all([resumo(recebido), resumo(esperado)]);
  return a.reduce((diferenca, byte, i) => diferenca | (byte ^ b[i]!), 0) === 0;
}

export function ambiente(nome: string): string {
  const valor = Deno.env.get(nome);
  if (!valor) throw new Error(`Variável ${nome} ausente nos segredos da função.`);
  return valor;
}

export function banco(): SupabaseClient {
  return createClient(ambiente('SUPABASE_URL'), ambiente('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  });
}

/** Exige POST com o token pessoal antes de executar. */
export function servir(atender: (pedido: Request) => Promise<Response>): void {
  Deno.serve(async (pedido) => {
    if (pedido.method === 'OPTIONS') return new Response(null, { headers: CORS });
    try {
      if (pedido.method !== 'POST') return responder({ erro: 'Use POST.' }, 405);
      if (!(await tokenValido(pedido.headers.get('x-radar-token'), ambiente('RADAR_TOKEN')))) {
        return responder({ erro: 'Token do Radar ausente ou incorreto.' }, 401);
      }
      return await atender(pedido);
    } catch (causa) {
      console.error(causa);
      return responder({ erro: causa instanceof Error ? causa.message : String(causa) }, 500);
    }
  });
}
