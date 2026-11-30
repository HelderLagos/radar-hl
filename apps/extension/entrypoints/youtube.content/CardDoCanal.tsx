import { useCallback, useEffect, useState } from 'react';
import { numero } from '../../lib/formatar';
import { pedir } from '../../lib/mensagens';
import type { Base, Falha, RefDeCanal, Respostas } from '../../lib/tipos';

type Dados = Respostas['paginaDoCanal'];
type Estado = { fase: 'carregando' } | { fase: 'erro'; falha: Falha } | { fase: 'pronto'; dados: Dados };

export function CardDoCanal({ canal }: { canal: RefDeCanal }) {
  const [estado, setEstado] = useState<Estado>({ fase: 'carregando' });
  // `canal` é um objeto novo a cada montagem; a chave do componente já muda quando o canal muda.
  const [alvo] = useState(canal);

  const carregar = useCallback(() => {
    setEstado({ fase: 'carregando' });
    void pedir({ tipo: 'paginaDoCanal', canal: alvo }).then((r) =>
      setEstado(r.ok ? { fase: 'pronto', dados: r.valor } : { fase: 'erro', falha: r.falha }),
    );
  }, [alvo]);

  useEffect(carregar, [carregar]);

  return (
    <section className="radar canal" aria-label="Radar HL" aria-busy={estado.fase === 'carregando'}>
      <header>
        <strong>Radar HL</strong>
        {estado.fase === 'pronto' && <span>{numero(estado.dados.inscritos)} inscritos</span>}
      </header>
      {estado.fase === 'carregando' && <p className="aviso">Calculando os números do canal…</p>}
      {estado.fase === 'erro' && (
        <div className="aviso" role="alert">
          <p>{estado.falha.mensagem}</p>
          <div className="botoes">
            <button type="button" onClick={carregar}>
              Tentar de novo
            </button>
            <button type="button" onClick={() => void pedir({ tipo: 'abrirPainel' })}>
              Abrir Configurações
            </button>
          </div>
        </div>
      )}
      {estado.fase === 'pronto' && <Numeros dados={estado.dados} />}
    </section>
  );
}

function Mediana({ rotulo, base }: { rotulo: string; base: Base }) {
  return (
    <div className="numero">
      <dt>{rotulo}</dt>
      <dd>{numero(base.mediana)}</dd>
      <dd className="nota">{base.amostra ? `em ${base.amostra} vídeos` : 'sem vídeos'}</dd>
    </div>
  );
}

function Numeros({ dados }: { dados: Dados }) {
  const [monitorado, setMonitorado] = useState(dados.monitorado);
  const [erro, setErro] = useState<string | null>(dados.avisoDoBanco);
  const [ocupado, setOcupado] = useState(false);

  const alternar = () => {
    setOcupado(true);
    setErro(null);
    void pedir({ tipo: 'monitorar', id: dados.id, titulo: dados.titulo, monitorado: !monitorado }).then((r) => {
      setOcupado(false);
      if (r.ok) setMonitorado(r.valor);
      else setErro(r.falha.mensagem);
    });
  };

  return (
    <>
      <dl className="numeros">
        <Mediana rotulo="Mediana de views, longos" base={dados.longo} />
        <Mediana rotulo="Mediana de views, Shorts" base={dados.short} />
        <div className="numero">
          <dt>Vídeos por semana</dt>
          <dd>{dados.porSemana === null ? 'n/d' : dados.porSemana.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</dd>
          <dd className="nota">nos envios recentes</dd>
        </div>
      </dl>
      {dados.melhores.length > 0 && (
        <div className="melhores">
          <p>Mais vistos entre os envios recentes</p>
          <ul>
            {dados.melhores.map((video) => (
              <li key={video.id}>
                <a href={`/watch?v=${video.id}`}>{video.titulo}</a> <span>{numero(video.views)} views</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="botoes">
        <button
          type="button"
          className={monitorado ? undefined : 'principal'}
          disabled={monitorado === null || ocupado}
          aria-pressed={monitorado ?? false}
          onClick={alternar}
          title={monitorado ? 'Clique para parar' : undefined}
        >
          {monitorado ? 'Canal monitorado' : 'Monitorar canal'}
        </button>
        {erro && <span role="alert">{erro}</span>}
      </div>
    </>
  );
}
