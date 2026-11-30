import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Armazem } from './cache';
import { frequenciaSemanal } from './formulas';
import { canalAberto } from './pagina';
import { alternarSalvo, CHAVE_CONEXAO, enderecoDoProjeto, migrarSalvos } from './radar';
import type { ItemSalvo } from './tipos';

function memoria(inicial: Record<string, unknown> = {}): Armazem & { dados: Record<string, unknown> } {
  const dados = { ...inicial };
  return {
    dados,
    get: async (chaves) => Object.fromEntries((chaves ?? Object.keys(dados)).filter((c) => c in dados).map((c) => [c, dados[c]])),
    set: async (itens) => void Object.assign(dados, itens),
    remove: async (chaves) => chaves.forEach((c) => delete dados[c]),
  };
}

const item = (referencia: string): ItemSalvo => ({
  tipo: 'video',
  referencia,
  titulo: 'T',
  canal: 'C',
  tags: [],
  nota: '',
  salvoEm: '2026-11-30T10:00:00.000Z',
});
const conexao = { [CHAVE_CONEXAO]: { url: 'https://abc.supabase.co', token: 't' } };

afterEach(() => vi.unstubAllGlobals());

describe('itens salvos', () => {
  it('ficam neste Chrome enquanto o banco não está conectado', async () => {
    const armazem = memoria();
    expect(await alternarSalvo(armazem, item('aaaaaaaaaaa'))).toBe(true);
    expect(Object.keys(armazem.dados)).toEqual(['salvo:video:aaaaaaaaaaa']);
    expect(await alternarSalvo(armazem, item('aaaaaaaaaaa'))).toBe(false);
    expect(armazem.dados).toEqual({});
  });

  it('só saem do Chrome depois de gravados no banco', async () => {
    const armazem = memoria({
      ...conexao,
      'salvo:video:aaaaaaaaaaa': item('aaaaaaaaaaa'),
      'salvo:video:bbbbbbbbbbb': item('bbbbbbbbbbb'),
    });
    let chamadas = 0;
    vi.stubGlobal('fetch', async () =>
      ++chamadas === 1 ? Response.json({ valor: null }) : Response.json({ erro: 'fora do ar' }, { status: 500 }),
    );
    await expect(migrarSalvos(armazem)).rejects.toThrow('fora do ar');
    expect(Object.keys(armazem.dados)).toEqual([CHAVE_CONEXAO, 'salvo:video:bbbbbbbbbbb']);
  });
});

describe('endereços', () => {
  it('só aceita projeto Supabase, para o token não vazar', () => {
    expect(enderecoDoProjeto(' https://abc123.supabase.co/rest/v1/ ')).toBe('https://abc123.supabase.co');
    expect(enderecoDoProjeto('https://abc.supabase.co.exemplo.com')).toBe('https://abc.supabase.co');
    expect(enderecoDoProjeto('https://exemplo.com')).toBeNull();
    expect(enderecoDoProjeto('http://abc.supabase.co')).toBeNull();
  });

  it('reconhece páginas de canal', () => {
    expect(canalAberto('https://www.youtube.com/@Canal.Teste/videos')).toEqual({ apelido: '@Canal.Teste' });
    expect(canalAberto(`https://www.youtube.com/channel/UC${'a'.repeat(22)}`)).toEqual({ id: `UC${'a'.repeat(22)}` });
    expect(canalAberto('https://www.youtube.com/watch?v=abcdefghijk')).toBeNull();
    expect(canalAberto('https://www.youtube.com/feed/subscriptions')).toBeNull();
  });

  it('estima vídeos por semana', () => {
    const agora = Date.parse('2026-11-30T00:00:00Z');
    expect(frequenciaSemanal(['2026-11-16T00:00:00Z', '2026-11-23T00:00:00Z'], agora)).toBe(1);
    expect(frequenciaSemanal(['2026-11-29T00:00:00Z'], agora)).toBeNull();
  });
});
