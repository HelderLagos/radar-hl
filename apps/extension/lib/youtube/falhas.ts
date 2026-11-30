import type { CodigoErro, Falha } from '../tipos.ts';

export class ErroRadar extends Error {
  constructor(
    readonly codigo: CodigoErro,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export function comoFalha(causa: unknown): Falha {
  if (causa instanceof ErroRadar) return { codigo: causa.codigo, mensagem: causa.message };
  return {
    codigo: 'inesperado',
    mensagem: `Erro inesperado: ${causa instanceof Error ? causa.message : String(causa)}`,
  };
}
