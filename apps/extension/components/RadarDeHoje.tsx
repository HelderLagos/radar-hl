import { useState } from 'react';
import { Line, LineChart, YAxis } from 'recharts';
import type { Tema } from '../lib/radar';
import { Aviso, botao, Capa, CartaoDeVideo, Consulta, useRadar } from './comum';

const FONTES: Record<string, string> = {
  outliers: 'Outliers',
  autocomplete: 'Autocomplete',
  trends: 'Trends',
  reddit: 'Reddit',
  tiktok: 'TikTok',
};

const dataBr = (iso: string) => iso.split('-').reverse().join('/');

export function RadarDeHoje() {
  const consulta = useRadar({ acao: 'temas' });
  return (
    <Consulta consulta={consulta}>
      {({ data, temas }) =>
        temas.length === 0 ? (
          <Aviso titulo="Nenhum tema ainda">
            Um tema aparece quando uma palavra monitorada pontua em pelo menos duas fontes. Confira as palavras e rode a
            coleta em <a className="underline" href="#/configuracoes">Configurações</a>.
          </Aviso>
        ) : (
          <div className="flex flex-col">
            <p className="mb-4 text-xs text-suave">
              Coleta de {data && dataBr(data)}. Por enquanto a nota soma outliers e autocomplete, no máximo 45 pontos.
              As outras fontes entram nas próximas fases.
            </p>
            {temas.map((tema) => (
              <Linha key={tema.tema} tema={tema} />
            ))}
          </div>
        )
      }
    </Consulta>
  );
}

function Linha({ tema }: { tema: Tema }) {
  const [aberto, setAberto] = useState(false);
  const novo = tema.curva.length <= 1;

  return (
    <article className="border-t border-linha py-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <p className="w-20 text-5xl font-bold tabular-nums">{Math.round(tema.nota)}</p>
        <div className="min-w-48 flex-1">
          <button type="button" aria-expanded={aberto} onClick={() => setAberto(!aberto)} className="cursor-pointer text-left text-xl font-bold hover:underline">
            {tema.tema}
          </button>
          {novo && <span className="ml-3 text-xs font-bold text-destaque">tema novo</span>}
          <p className="mt-1 text-xs text-suave">{tema.motivo}</p>
          <p className="mt-2 flex flex-wrap gap-2">
            {tema.fontes.map((fonte) => (
              <span key={fonte} className="rounded-full border border-linha px-2.5 py-0.5 text-xs">
                {FONTES[fonte] ?? fonte}
              </span>
            ))}
          </p>
        </div>
        <figure className="m-0" aria-label={`Nota dos últimos dias: ${tema.curva.map((c) => c.nota).join(', ')}`}>
          <LineChart width={120} height={48} data={tema.curva} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
            <YAxis hide domain={[0, 100]} />
            <Line dataKey="nota" stroke="currentColor" strokeWidth={2} dot={tema.curva.length < 2} isAnimationActive={false} />
          </LineChart>
          <figcaption className="text-center text-xs text-suave">7 dias</figcaption>
        </figure>
        <div className="flex flex-wrap gap-2">
          {tema.videos.map((video) => (
            <div key={video.id} className="w-24">
              <Capa video={video} />
            </div>
          ))}
        </div>
      </div>
      {aberto && (
        <div className="mt-5 flex flex-col items-start gap-4">
          {tema.videos.length === 0 ? (
            <p className="text-sm text-suave">Nenhum vídeo com outlier calculado nos últimos 7 dias.</p>
          ) : (
            <div className="grid w-full grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-5">
              {tema.videos.map((video) => (
                <CartaoDeVideo key={video.id} video={video} />
              ))}
            </div>
          )}
          <button type="button" disabled className={botao}>
            Gerar pauta (Fase 4)
          </button>
        </div>
      )}
    </article>
  );
}
