import { describe, expect, it } from 'vitest';
import { TELAS, telaDoHash } from './telas';

describe('telas', () => {
  it('segue a ordem de navegação do escopo', () => {
    expect(TELAS.map((tela) => tela.nome)).toEqual([
      'Radar de hoje',
      'Outliers',
      'Pesquisa',
      'Concorrentes',
      'Biblioteca',
      'Ideias',
      'Configurações',
    ]);
  });

  it('resolve o hash e cai no Radar de hoje quando não reconhece', () => {
    expect(telaDoHash('#/outliers').id).toBe('outliers');
    expect(telaDoHash('#configuracoes').id).toBe('configuracoes');
    expect(telaDoHash('').id).toBe('radar');
    expect(telaDoHash('#/nao-existe').id).toBe('radar');
  });

  it('não usa travessão nem emoji nos textos', () => {
    const textos = TELAS.flatMap((tela) => [tela.nome, tela.resumo, tela.vazio]);
    for (const texto of textos) {
      expect(texto).not.toMatch(/[–—]|\p{Extended_Pictographic}/u);
    }
  });
});
