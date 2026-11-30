import { multiplicador, numero } from '../lib/formatar';
import type { VideoDoRadar } from '../lib/radar';
import { Aviso, botao, Consulta, linkDe, useGravar, useRadar } from './comum';

export function Concorrentes() {
  const consulta = useRadar({ acao: 'concorrentes' });
  const gravar = useGravar();

  return (
    <Consulta consulta={consulta}>
      {(canais) =>
        canais.length === 0 ? (
          <Aviso titulo="Nenhum canal monitorado">
            Abra um canal no YouTube e clique em Monitorar canal no card do Radar.
          </Aviso>
        ) : (
          <div className="flex flex-col">
            {gravar.error && <p role="alert" className="mb-3 text-sm text-destaque">{gravar.error.message}</p>}
            {canais.map((canal) => (
              <article key={canal.id} className="grid gap-4 border-t border-linha py-5 lg:grid-cols-[1.3fr_1fr_2fr_2fr_auto] lg:items-center">
                <div>
                  <a className="font-bold hover:underline" href={`https://www.youtube.com/channel/${canal.id}`} target="_blank" rel="noreferrer">
                    {canal.titulo}
                  </a>
                  <p className="text-xs text-suave">{numero(canal.inscritos)} inscritos</p>
                </div>
                <div>
                  <p className="text-2xl font-bold tabular-nums">{numero(canal.mediana_views_longo)}</p>
                  <p className="text-xs text-suave">mediana de longos, Shorts {numero(canal.mediana_views_shorts)}</p>
                </div>
                <Destaque rotulo="Último vídeo" video={canal.ultimo} />
                <Destaque rotulo="Maior outlier em 30 dias" video={canal.maior} />
                <button
                  type="button"
                  className={botao}
                  disabled={gravar.isPending}
                  onClick={() => gravar.mutate({ acao: 'monitorar', id: canal.id, titulo: canal.titulo, monitorado: false })}
                >
                  Parar de monitorar
                </button>
              </article>
            ))}
          </div>
        )
      }
    </Consulta>
  );
}

function Destaque({ rotulo, video }: { rotulo: string; video: VideoDoRadar | null }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-suave">{rotulo}</p>
      {video ? (
        <a className="line-clamp-2 text-sm hover:underline" href={linkDe(video.id)} target="_blank" rel="noreferrer">
          <strong className={(video.outlier ?? 0) >= 10 ? 'text-destaque' : undefined}>{multiplicador(video.outlier)}</strong>{' '}
          {video.titulo}
        </a>
      ) : (
        <p className="text-sm text-suave">Aguardando a próxima coleta</p>
      )}
    </div>
  );
}
