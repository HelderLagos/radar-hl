/** Contrato entre o painel e a função `radar`. */
import { z } from 'zod';

const idDeCanal = z.string().regex(/^UC[\w-]{22}$/);
const referencia = z.string().regex(/^[\w-]{11,24}$/);

export const pedidoRadar = z.discriminatedUnion('acao', [
  z.object({ acao: z.literal('temas') }),
  z.object({
    acao: z.literal('outliers'),
    formato: z.enum(['longo', 'short']).optional(),
    nicho: z.string().max(80).optional(),
    inscritos: z.enum(['ate10k', 'de10a100k', 'acima100k']).optional(),
    dias: z.number().int().min(1).max(30).default(7),
  }),
  z.object({ acao: z.literal('concorrentes') }),
  z.object({ acao: z.literal('canal'), id: idDeCanal }),
  z.object({
    acao: z.literal('monitorar'),
    id: idDeCanal,
    titulo: z.string().max(200),
    monitorado: z.boolean(),
    nicho: z.string().max(80).optional(),
  }),
  z.object({ acao: z.literal('salvos') }),
  z.object({
    acao: z.literal('salvar'),
    item: z.object({
      tipo: z.enum(['video', 'capa', 'canal']),
      referencia,
      titulo: z.string().max(300),
      canal: z.string().max(200),
      tags: z.array(z.string().max(100)).max(100),
      nota: z.string().max(5000),
      salvoEm: z.iso.datetime(),
    }),
  }),
  z.object({ acao: z.literal('remover'), tipo: z.enum(['video', 'capa', 'canal']), referencia }),
  z.object({ acao: z.literal('salvo'), tipo: z.enum(['video', 'capa', 'canal']), referencia }),
  z.object({ acao: z.literal('pesos') }),
  z.object({
    acao: z.literal('gravarPesos'),
    pesos: z.object({
      trends: z.number().min(0).max(100),
      outliers: z.number().min(0).max(100),
      autocomplete: z.number().min(0).max(100),
      reddit: z.number().min(0).max(100),
      tiktok: z.number().min(0).max(100),
    }),
  }),
  z.object({ acao: z.literal('palavras') }),
  z.object({
    acao: z.literal('gravarPalavra'),
    termo: z.string().trim().toLowerCase().min(2).max(80),
    nicho: z.string().trim().max(80).default(''),
    busca: z.string().trim().toLowerCase().max(80).default(''),
    ativo: z.boolean().default(true),
  }),
  z.object({ acao: z.literal('removerPalavra'), termo: z.string().max(80) }),
  z.object({ acao: z.literal('estado') }),
]);

export type PedidoRadar = z.infer<typeof pedidoRadar>;
