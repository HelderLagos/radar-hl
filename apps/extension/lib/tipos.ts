import { z } from 'zod';
import type { Formato } from './formulas.ts';
import type { NotaSeo } from './seo.ts';

export const idDeVideo = z.string().regex(/^[\w-]{11}$/);

export type CodigoErro =
  | 'sem_chave'
  | 'chave_recusada'
  | 'cota_esgotada'
  | 'rede'
  | 'nao_encontrado'
  | 'resposta_invalida'
  | 'inesperado';

export interface Falha {
  codigo: CodigoErro;
  mensagem: string;
}

export type Resultado<T> = { ok: true; valor: T } | { ok: false; falha: Falha };

/** Régua do canal para um formato. */
export interface Base {
  mediana: number | null;
  /** Quantos vídeos entraram na mediana. */
  amostra: number;
  coletadoEm: number;
}

export interface Card {
  id: string;
  titulo: string;
  canalId: string;
  canal: string;
  formato: Formato;
  views: number | null;
  publicadoEm: string;
  idadeHoras: number;
  vph: number | null;
  engajamento: number | null;
  /** Curtidas ocultas pelo canal deixam o engajamento sem valor. */
  curtidasOcultas: boolean;
  outlier: number | null;
  base: Base;
  tags: string[];
  seo: NotaSeo;
  aoVivo: boolean;
}

export interface Selo {
  outlier: number;
  vph: number | null;
}

export interface Configuracoes {
  chaveYoutube: string;
  selosAtivos: boolean;
  /** Outlier mínimo para a capa ganhar selo. */
  seloAPartirDe: number;
  /** A partir daqui a borda fica vermelha. */
  seloDestaqueEm: number;
}

export const CONFIGURACOES_PADRAO: Configuracoes = {
  chaveYoutube: '',
  selosAtivos: true,
  seloAPartirDe: 3,
  seloDestaqueEm: 10,
};

/** Como o endereço identifica o canal: `/channel/UC...` ou `/@apelido`. */
export const refDeCanal = z.union([
  z.object({ id: z.string().regex(/^UC[\w-]{22}$/) }),
  z.object({ apelido: z.string().min(2).max(100) }),
]);
export type RefDeCanal = z.infer<typeof refDeCanal>;

export interface ResumoDoCanal {
  id: string;
  titulo: string;
  inscritos: number | null;
  longo: Base;
  short: Base;
  /** Vídeos publicados por semana, estimado pelos envios recentes. */
  porSemana: number | null;
  melhores: { id: string; titulo: string; views: number }[];
}

export const itemSalvo = z.object({
  tipo: z.enum(['video', 'capa']),
  referencia: idDeVideo,
  titulo: z.string(),
  canal: z.string(),
  tags: z.array(z.string()),
  nota: z.string(),
  salvoEm: z.string(),
});

/** Espelha a tabela `saved_items`, para migrar ao Supabase na Fase 2. */
export type ItemSalvo = z.infer<typeof itemSalvo>;

export const pedido = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('card'), id: idDeVideo, short: z.boolean() }),
  z.object({
    tipo: z.literal('selos'),
    videos: z.array(z.object({ id: idDeVideo, short: z.boolean() })).max(200),
  }),
  z.object({ tipo: z.literal('baixarCapa'), id: idDeVideo }),
  z.object({ tipo: z.literal('estaSalvo'), id: idDeVideo }),
  z.object({ tipo: z.literal('alternarSalvo'), item: itemSalvo }),
  z.object({ tipo: z.literal('paginaDoCanal'), canal: refDeCanal }),
  z.object({ tipo: z.literal('monitorar'), id: z.string(), titulo: z.string(), monitorado: z.boolean() }),
  z.object({ tipo: z.literal('abrirPainel') }),
  z.object({ tipo: z.literal('testarChave') }),
  z.object({ tipo: z.literal('limparCache') }),
]);

export type Pedido = z.infer<typeof pedido>;

export interface Respostas {
  card: Card & { destaqueEm: number };
  /** Só entram os vídeos com outlier a partir do limite configurado. */
  selos: { selos: Record<string, Selo>; destaqueEm: number };
  baixarCapa: { resolucao: string };
  estaSalvo: boolean;
  alternarSalvo: boolean;
  paginaDoCanal: ResumoDoCanal & { monitorado: boolean | null; avisoDoBanco: string | null };
  monitorar: boolean;
  abrirPainel: null;
  testarChave: null;
  limparCache: number;
}
