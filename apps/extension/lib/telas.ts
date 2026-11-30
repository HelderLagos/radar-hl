/** Telas do painel, na ordem da navegação lateral (SPEC.md, "Telas e identidade visual"). */
export const TELAS = [
  {
    id: 'radar',
    nome: 'Radar de hoje',
    resumo: 'Os 10 temas que mais subiram, com a nota de sinal cruzado e o porquê.',
    vazio: 'Nenhum tema ainda. A coleta diária entra na Fase 2.',
    fase: 2,
  },
  {
    id: 'outliers',
    nome: 'Outliers',
    resumo: 'Capas que superaram o normal do próprio canal.',
    vazio: 'Nenhum outlier coletado. A grade e os filtros entram na Fase 2.',
    fase: 2,
  },
  {
    id: 'pesquisa',
    nome: 'Pesquisa',
    resumo: 'Autocomplete, curva do Trends, nota de oportunidade e os 10 vídeos que ranqueiam.',
    vazio: 'A pesquisa de palavra entra na Fase 3.',
    fase: 3,
  },
  {
    id: 'concorrentes',
    nome: 'Concorrentes',
    resumo: 'Mediana de views, último vídeo e maior outlier de cada canal monitorado.',
    vazio: 'Nenhum canal monitorado. Esta tela entra na Fase 2.',
    fase: 2,
  },
  {
    id: 'biblioteca',
    nome: 'Biblioteca',
    resumo: 'Capas salvas, com tags e nota livre.',
    vazio: 'Nada salvo ainda. A biblioteca entra na Fase 2.',
    fase: 2,
  },
  {
    id: 'ideias',
    nome: 'Ideias',
    resumo: 'Pautas com título, gancho, roteiro AIDA e vídeo de origem.',
    vazio: 'Nenhuma pauta ainda. A geração com o Claude entra na Fase 4.',
    fase: 4,
  },
  {
    id: 'configuracoes',
    nome: 'Configurações',
    resumo: 'Nichos, palavras, canais, pesos do sinal cruzado e chaves de API.',
    vazio: 'A chave do YouTube entra aqui na Fase 1. Os demais ajustes vêm nas fases seguintes.',
    fase: 1,
  },
] as const;

export type Tela = (typeof TELAS)[number];

/** Converte o hash da URL (`#/outliers`) na tela. Hash desconhecido cai no Radar de hoje. */
export function telaDoHash(hash: string): Tela {
  const id = hash.replace(/^#\/?/, '');
  return TELAS.find((tela) => tela.id === id) ?? TELAS[0];
}
