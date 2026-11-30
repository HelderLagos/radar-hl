import { useCallback, useEffect, useState } from 'react';
import { idade, multiplicador, numero, porcentagem } from '../../lib/formatar';
import { pedir } from '../../lib/mensagens';
import { AMOSTRA_MINIMA } from '../../lib/motor';
import type { Falha, ItemSalvo, Respostas } from '../../lib/tipos';

type Dados = Respostas['card'];
type Estado = { fase: 'carregando' } | { fase: 'erro'; falha: Falha } | { fase: 'pronto'; dados: Dados };

export function Card({ id, short }: { id: string; short: boolean }) {
  const [estado, setEstado] = useState<Estado>({ fase: 'carregando' });

  const carregar = useCallback(() => {
    setEstado({ fase: 'carregando' });
    void pedir({ tipo: 'card', id, short }).then((r) =>
      setEstado(r.ok ? { fase: 'pronto', dados: r.valor } : { fase: 'erro', falha: r.falha }),
    );
  }, [id, short]);

  useEffect(carregar, [carregar]);

  return (
    <section className="radar" aria-label="Radar HL" aria-busy={estado.fase === 'carregando'}>
      <header>
        <strong>Radar HL</strong>
        {estado.fase === 'pronto' && (
          <span>
            {estado.dados.formato === 'short' ? 'Short' : 'Vídeo longo'}, publicado há{' '}
            {idade(estado.dados.idadeHoras)}
            {estado.dados.aoVivo && ', ao vivo ou agendado'}
          </span>
        )}
      </header>

      {estado.fase === 'carregando' && <p className="aviso">Calculando os números do canal…</p>}

      {estado.fase === 'erro' && (
        <div className="aviso" role="alert">
          <p>{estado.falha.mensagem}</p>
          <div className="botoes">
            {(estado.falha.codigo === 'sem_chave' || estado.falha.codigo === 'chave_recusada') && (
              <button type="button" className="principal" onClick={() => void pedir({ tipo: 'abrirPainel' })}>
                Abrir Configurações
              </button>
            )}
            <button type="button" onClick={carregar}>
              Tentar de novo
            </button>
            <Capa id={id} />
          </div>
        </div>
      )}

      {estado.fase === 'pronto' && <Numeros dados={estado.dados} />}
    </section>
  );
}

function Numero({ rotulo, valor, nota, atencao }: { rotulo: string; valor: string; nota: string; atencao?: boolean }) {
  return (
    <div className={atencao ? 'numero atencao' : 'numero'}>
      <dt>{rotulo}</dt>
      <dd>{valor}</dd>
      <dd className="nota">{nota}</dd>
    </div>
  );
}

function Numeros({ dados }: { dados: Dados }) {
  const { base, seo } = dados;
  const faltando = seo.itens.filter((item) => !item.ok);
  const poucos = base.amostra < AMOSTRA_MINIMA;

  return (
    <>
      <dl className="numeros">
        <Numero
          rotulo="Outlier"
          valor={multiplicador(dados.outlier)}
          atencao={!poucos && dados.outlier !== null && dados.outlier >= dados.destaqueEm}
          nota={
            base.mediana === null
              ? 'sem vídeos para comparar'
              : `mediana ${numero(base.mediana)} em ${base.amostra} vídeos${poucos ? ', amostra pequena' : ''}`
          }
        />
        <Numero rotulo="Views por hora" valor={numero(dados.vph)} nota={`${numero(dados.views)} views`} />
        <Numero
          rotulo="Engajamento"
          valor={porcentagem(dados.engajamento)}
          nota={dados.curtidasOcultas ? 'curtidas ocultas' : 'curtidas e comentários por view'}
        />
        <Numero
          rotulo="SEO"
          valor={String(seo.nota)}
          nota={faltando.length === 0 ? 'checklist completo' : `${faltando.length} de ${seo.itens.length} pendentes`}
        />
      </dl>

      {faltando.length > 0 && (
        <details>
          <summary>O que falta no SEO</summary>
          <ul>
            {faltando.map((item) => (
              <li key={item.id}>
                {item.falta} <span>{item.pontos} pontos</span>
              </li>
            ))}
          </ul>
          <p>
            {seo.palavraPrincipal
              ? `Palavra principal estimada pelo Radar: ${seo.palavraPrincipal}`
              : 'O Radar não identificou uma palavra principal.'}
          </p>
        </details>
      )}

      <div className="tags">
        {dados.tags.length === 0 ? (
          <span className="vazio">Vídeo sem tags</span>
        ) : (
          dados.tags.map((tag, i) => <span key={`${i}-${tag}`}>{tag}</span>)
        )}
      </div>

      <div className="botoes">
        <Salvar dados={dados} />
        <Capa id={dados.id} />
        <button type="button" disabled title="Chega na Fase 4">
          Remix com Claude (Fase 4)
        </button>
      </div>
    </>
  );
}

function Salvar({ dados }: { dados: Dados }) {
  const [salvo, setSalvo] = useState<boolean>();
  const [erro, setErro] = useState<string>();

  useEffect(() => {
    void pedir({ tipo: 'estaSalvo', id: dados.id }).then((r) =>
      r.ok ? setSalvo(r.valor) : setErro(r.falha.mensagem),
    );
  }, [dados.id]);

  const alternar = () => {
    const item: ItemSalvo = {
      tipo: 'video',
      referencia: dados.id,
      titulo: dados.titulo,
      canal: dados.canal,
      tags: dados.tags,
      nota: '',
      salvoEm: new Date().toISOString(),
    };
    setErro(undefined);
    void pedir({ tipo: 'alternarSalvo', item }).then((r) =>
      r.ok ? setSalvo(r.valor) : setErro(r.falha.mensagem),
    );
  };

  return (
    <>
      <button
        type="button"
        className={salvo ? undefined : 'principal'}
        aria-pressed={salvo ?? false}
        disabled={salvo === undefined}
        onClick={alternar}
        title={salvo ? 'Clique para remover' : undefined}
      >
        {salvo ? 'Salvo no Radar' : 'Salvar no Radar'}
      </button>
      {erro && <span role="alert">{erro}</span>}
    </>
  );
}

function Capa({ id }: { id: string }) {
  const [aviso, setAviso] = useState<string>();
  const [ocupado, setOcupado] = useState(false);

  const baixar = () => {
    setOcupado(true);
    setAviso(undefined);
    void pedir({ tipo: 'baixarCapa', id }).then((r) => {
      setOcupado(false);
      setAviso(r.ok ? `Capa ${r.valor.resolucao} enviada para os downloads` : r.falha.mensagem);
    });
  };

  return (
    <>
      <button type="button" disabled={ocupado} onClick={baixar}>
        Baixar capa
      </button>
      {aviso && <span role="status">{aviso}</span>}
    </>
  );
}
