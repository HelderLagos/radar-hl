import { z } from 'zod';
import type { Armazem } from './cache';
import { CONFIGURACOES_PADRAO, type Configuracoes } from './tipos';

export const CHAVE_CONFIGURACOES = 'configuracoes';

const { chaveYoutube, selosAtivos, seloAPartirDe, seloDestaqueEm } = CONFIGURACOES_PADRAO;

const formato = z.object({
  chaveYoutube: z.string().catch(chaveYoutube),
  selosAtivos: z.boolean().catch(selosAtivos),
  seloAPartirDe: z.number().min(0).catch(seloAPartirDe),
  seloDestaqueEm: z.number().min(0).catch(seloDestaqueEm),
});

export async function lerConfiguracoes(armazem: Armazem): Promise<Configuracoes> {
  const salvo = (await armazem.get([CHAVE_CONFIGURACOES]))[CHAVE_CONFIGURACOES];
  const lido = formato.safeParse(salvo);
  return lido.success ? lido.data : CONFIGURACOES_PADRAO;
}

export async function gravarConfiguracoes(armazem: Armazem, novas: Configuracoes): Promise<void> {
  await armazem.set({ [CHAVE_CONFIGURACOES]: { ...novas, chaveYoutube: novas.chaveYoutube.trim() } });
}
