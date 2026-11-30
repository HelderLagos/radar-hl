import { useState, type ReactNode } from 'react';
import { Aviso, campo, CartaoDeVideo, Consulta, useRadar } from './comum';

type Inscritos = '' | 'ate10k' | 'de10a100k' | 'acima100k';
type Formato = '' | 'longo' | 'short';

export function Outliers() {
  const [nicho, setNicho] = useState('');
  const [inscritos, setInscritos] = useState<Inscritos>('');
  const [dias, setDias] = useState(7);
  const [formato, setFormato] = useState<Formato>('longo');
  const palavras = useRadar({ acao: 'palavras' });
  const nichos = [...new Set((palavras.data ?? []).map((p) => p.nicho).filter(Boolean))];
  const consulta = useRadar({
    acao: 'outliers',
    dias,
    ...(nicho && { nicho }),
    ...(inscritos && { inscritos }),
    ...(formato && { formato }),
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-3">
        <Filtro rotulo="Nicho" valor={nicho} aoMudar={setNicho}>
          <option value="">Todos</option>
          {nichos.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </Filtro>
        <Filtro rotulo="Inscritos" valor={inscritos} aoMudar={(v) => setInscritos(v as Inscritos)}>
          <option value="">Todos</option>
          <option value="ate10k">Até 10 mil</option>
          <option value="de10a100k">10 a 100 mil</option>
          <option value="acima100k">Acima de 100 mil</option>
        </Filtro>
        <Filtro rotulo="Período" valor={String(dias)} aoMudar={(v) => setDias(Number(v))}>
          <option value="2">Últimas 48 horas</option>
          <option value="7">7 dias</option>
          <option value="30">30 dias</option>
        </Filtro>
        <Filtro rotulo="Formato" valor={formato} aoMudar={(v) => setFormato(v as Formato)}>
          <option value="">Todos</option>
          <option value="longo">Longos</option>
          <option value="short">Shorts</option>
        </Filtro>
      </div>
      <Consulta consulta={consulta}>
        {(videos) =>
          videos.length === 0 ? (
            <Aviso>Nenhum vídeo em português com 3x ou mais e ao menos 10 mil views nestes filtros.</Aviso>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-x-5 gap-y-8">
              {videos.map((video) => (
                <CartaoDeVideo key={video.id} video={video} />
              ))}
            </div>
          )
        }
      </Consulta>
    </div>
  );
}

function Filtro({ rotulo, valor, aoMudar, children }: { rotulo: string; valor: string; aoMudar: (v: string) => void; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-suave">
      {rotulo}
      <select className={`${campo} text-texto`} value={valor} onChange={(e) => aoMudar(e.target.value)}>
        {children}
      </select>
    </label>
  );
}
