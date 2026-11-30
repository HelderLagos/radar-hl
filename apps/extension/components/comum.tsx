import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { browser } from 'wxt/browser';
import { multiplicador, numero } from '../lib/formatar';
import { alternarSalvo, chamarRadar, type Pedido, type Respostas, type VideoDoRadar } from '../lib/radar';
import { ErroRadar } from '../lib/youtube/falhas';

export const botao =
  'cursor-pointer border border-linha px-4 py-2.5 text-sm hover:bg-realce disabled:cursor-default disabled:text-suave';
export const botaoPrincipal =
  'cursor-pointer bg-destaque px-5 py-2.5 text-sm font-bold disabled:cursor-default disabled:opacity-60';
export const campo = 'border border-linha bg-fundo px-3 py-2.5 text-sm';

export const capaDe = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const linkDe = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export function useRadar<P extends Pedido>(pedido: P) {
  return useQuery<Respostas[P['acao']]>({
    queryKey: ['radar', pedido],
    queryFn: () => chamarRadar(browser.storage.local, pedido),
  });
}

/** Grava no banco e atualiza todas as telas. */
export function useGravar() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (pedido: Pedido) => chamarRadar(browser.storage.local, pedido),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['radar'] }),
  });
}

export function Aviso({ titulo, children }: { titulo?: string; children?: ReactNode }) {
  return (
    <section className="flex flex-col items-start gap-3 border border-dashed border-linha p-6">
      {titulo && <h2 className="text-xl font-bold">{titulo}</h2>}
      <div className="max-w-md text-sm">{children}</div>
    </section>
  );
}

export function Erro({ causa }: { causa: unknown }) {
  const semBanco = causa instanceof ErroRadar && causa.codigo === 'sem_chave';
  return (
    <div role="alert" className="flex flex-col items-start gap-3 border border-destaque p-5 text-sm">
      <p>{causa instanceof Error ? causa.message : String(causa)}</p>
      {semBanco && (
        <a className={botao} href="#/configuracoes">
          Abrir Configurações
        </a>
      )}
    </div>
  );
}

/** Estados comuns de uma consulta: carregando, erro e conteúdo. */
export function Consulta<T>({
  consulta,
  children,
}: {
  consulta: { data: T | undefined; error: unknown; isPending: boolean };
  children: (dados: T) => ReactNode;
}) {
  if (consulta.error) return <Erro causa={consulta.error} />;
  if (consulta.isPending || consulta.data === undefined) return <p className="text-sm text-suave">Carregando…</p>;
  return <>{children(consulta.data)}</>;
}

export function Capa({ video }: { video: VideoDoRadar }) {
  const alto = (video.outlier ?? 0) >= 10;
  return (
    <a href={linkDe(video.id)} target="_blank" rel="noreferrer" className="relative block" title={video.titulo}>
      <img src={capaDe(video.id)} alt={video.titulo} loading="lazy" className="aspect-video w-full object-cover" />
      {video.outlier !== null && (
        <span
          className={`absolute top-2 left-2 rounded-full border-2 bg-fundo px-2 py-0.5 text-xs font-bold ${
            alto ? 'border-destaque' : 'border-transparent'
          }`}
        >
          {multiplicador(video.outlier)}
        </span>
      )}
    </a>
  );
}

export function CartaoDeVideo({ video }: { video: VideoDoRadar }) {
  const cliente = useQueryClient();
  const salvar = useMutation({
    mutationFn: () =>
      alternarSalvo(browser.storage.local, {
        tipo: 'video',
        referencia: video.id,
        titulo: video.titulo,
        canal: video.canal,
        tags: video.tags,
        nota: '',
        salvoEm: new Date().toISOString(),
      }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['radar'] }),
  });

  return (
    <article className="flex flex-col gap-2">
      <Capa video={video} />
      <h3 className="line-clamp-2 text-sm font-bold">{video.titulo}</h3>
      <p className="text-xs text-suave">
        {video.canal}, {numero(video.inscritos)} inscritos
      </p>
      <p className="text-xs text-suave">
        {numero(video.vph)} views por hora, {numero(video.views)} views
      </p>
      <button type="button" className={`${botao} self-start !py-1.5 !text-xs`} disabled={salvar.isPending} onClick={() => salvar.mutate()}>
        {salvar.data === undefined ? 'Salvar' : salvar.data ? 'Salvo' : 'Removido'}
      </button>
      {salvar.error && <p role="alert" className="text-xs text-destaque">{salvar.error.message}</p>}
    </article>
  );
}
