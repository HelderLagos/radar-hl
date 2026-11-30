/** Exportação das capas escolhidas como referência visual, em Markdown. */
import type { Salvo } from './radar';

const umaLinha = (texto: string) => texto.replace(/\s+/g, ' ').replace(/[[\]]/g, '\\$&').trim();

export function paraMarkdown(itens: readonly Salvo[]): string {
  const blocos = itens.map((item) =>
    [
      `## ${umaLinha(item.titulo) || item.referencia}`,
      '',
      `![capa](https://i.ytimg.com/vi/${item.referencia}/hqdefault.jpg)`,
      '',
      `- Canal: ${umaLinha(item.canal)}`,
      `- Link: https://www.youtube.com/watch?v=${item.referencia}`,
      `- Tags: ${item.tags.map(umaLinha).join(', ') || 'sem tags'}`,
      `- Nota: ${umaLinha(item.nota) || 'sem nota'}`,
    ].join('\n'),
  );
  return `# Referências do Radar HL\n\n${blocos.join('\n\n')}\n`;
}
