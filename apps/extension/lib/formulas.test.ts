import { describe, expect, it } from 'vitest';
import { diaDaCota } from './consumo';
import { duracaoEmSegundos, engajamento, mediana, outlier, viewsPorHora } from './formulas';
import { videoAberto, videoDoLink } from './pagina';
import { notaSeo, temCapitulos } from './seo';

describe('fórmulas', () => {
  it('calcula a mediana sem deixar um viral distorcer', () => {
    expect(mediana([100, 120, 90, 110, 1_000_000])).toBe(110);
    expect(mediana([10, 30])).toBe(20);
    expect(mediana([])).toBeNull();
  });

  it('devolve desconhecido em vez de zero', () => {
    expect(outlier(500, null)).toBeNull();
    expect(outlier(500, 0)).toBeNull();
    expect(outlier(840, 100)).toBeCloseTo(8.4);
    expect(engajamento(1000, null, 10)).toBeNull();
    expect(engajamento(1000, 40, null)).toBeCloseTo(0.04);
  });

  it('usa no mínimo 1 hora nas views por hora', () => {
    const agora = Date.parse('2026-11-30T12:00:00Z');
    expect(viewsPorHora(600, '2026-11-30T02:00:00Z', agora)).toBe(60);
    expect(viewsPorHora(600, '2026-11-30T11:50:00Z', agora)).toBe(600);
    expect(viewsPorHora(600, '2026-12-01T00:00:00Z', agora)).toBeNull();
  });

  it('lê a duração ISO 8601', () => {
    expect(duracaoEmSegundos('PT1H2M3S')).toBe(3723);
    expect(duracaoEmSegundos('PT45S')).toBe(45);
    expect(duracaoEmSegundos('P1DT1M')).toBe(86460);
    expect(duracaoEmSegundos('45s')).toBeNull();
  });

  it('vira o dia da cota no horário do Pacífico', () => {
    expect(diaDaCota(Date.parse('2026-11-30T07:59:00Z'))).toBe('2026-11-29');
    expect(diaDaCota(Date.parse('2026-11-30T08:01:00Z'))).toBe('2026-11-30');
  });
});

describe('nota de SEO', () => {
  const descricao = `Como editar vídeo com IA do zero.\n${'x'.repeat(200)}\n0:00 Abertura\n1:10 Cortes\n3:00 Legenda`;
  const tags = ['editar vídeo', 'ia', 'capcut', 'reels', 'edição'];

  it('dá 100 quando o checklist inteiro passa', () => {
    const nota = notaSeo('Como EDITAR VIDEO com IA em poucos minutos', descricao, tags);
    expect(nota.nota).toBe(100);
    expect(nota.palavraPrincipal).toBe('editar vídeo');
  });

  it('aponta o que falta', () => {
    const nota = notaSeo('Oi', '', []);
    expect(nota.nota).toBe(0);
    expect(nota.itens.every((item) => !item.ok)).toBe(true);
  });

  it('pula o nome do canal, mesmo escrito errado, ao escolher a palavra principal', () => {
    const doCanal = ['jonny viccari', 'jonny vicari', 'johnny vicari', 'jonnyviccari'];
    const nota = notaSeo('Título', '', [...doCanal, 'criação de conteúdo'], 'Jonny Viccari');
    expect(nota.palavraPrincipal).toBe('criação de conteúdo');
    expect(notaSeo('Receitas fáceis', '', ['receitas'], 'Receitas da Ana').palavraPrincipal).toBe('receitas');
    expect(notaSeo('Agência com IA', 'IA na prática', doCanal, 'Jonny Viccari').palavraPrincipal).toBe('agencia');
  });

  it('não casa a palavra dentro de outra', () => {
    const nota = notaSeo('Dia a dia de uma agência', 'Histórias do dia', ['ia']);
    expect(nota.itens.find((i) => i.id === 'palavra-titulo')?.ok).toBe(false);
  });

  it('exige capítulos começando em 0:00 e em ordem', () => {
    expect(temCapitulos('0:00 a\n00:30 b\n1:02:03 c')).toBe(true);
    expect(temCapitulos('0:10 a\n0:30 b\n1:00 c')).toBe(false);
    expect(temCapitulos('0:00 a\n2:00 b\n1:00 c')).toBe(false);
    expect(temCapitulos('0:00 a\n1:00 b')).toBe(false);
  });
});

describe('endereços do YouTube', () => {
  it('reconhece capas de vídeo e de Short', () => {
    expect(videoDoLink('/watch?v=abcdefghijk&t=30s')).toEqual({ id: 'abcdefghijk', short: false });
    expect(videoDoLink('/shorts/abcdefghijk')).toEqual({ id: 'abcdefghijk', short: true });
  });

  it('ignora mixes, links externos e IDs inválidos', () => {
    expect(videoDoLink('/watch?v=abcdefghijk&list=RDabc&start_radio=1')).toBeNull();
    expect(videoDoLink('https://exemplo.com/watch?v=abcdefghijk')).toBeNull();
    expect(videoDoLink('/watch?v=curto')).toBeNull();
    expect(videoAberto('https://www.youtube.com/results?v=abcdefghijk')).toBeNull();
  });
});
