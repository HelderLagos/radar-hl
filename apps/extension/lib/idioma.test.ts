import { describe, expect, it } from 'vitest';
import { ehPortugues } from './idioma';

describe('idioma do vídeo', () => {
  it('respeita o idioma declarado', () => {
    expect(ehPortugues('pt-BR', 'Claude tutorial', '')).toBe(true);
    expect(ehPortugues('en', 'Como você pode usar isso', '')).toBe(false);
    expect(ehPortugues('es-419', 'Inteligencia artificial', '')).toBe(false);
  });

  it('recusa outra escrita mesmo declarada como português', () => {
    expect(ehPortugues('pt', 'Натравил Claude на Яндекс Еду', '')).toBe(false);
  });

  it('sem declaração, decide pelo texto', () => {
    expect(ehPortugues(null, 'Como usar o Claude na criação de conteúdo', '')).toBe(true);
    expect(ehPortugues('zxx', 'Jovem chama atenção nas redes sociais', '')).toBe(true);
    expect(ehPortugues(null, 'Teaching Claude with a Tomato', 'This is how you do it')).toBe(false);
    expect(ehPortugues(null, 'El nuevo invento que podría cambiar la inteligencia artificial', '')).toBe(false);
    expect(ehPortugues(null, '#chatgpt #shorts', '')).toBe(false);
  });
});
