/** Configurações que moram no Supabase: conexão, palavras, pesos e coleta. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { browser } from 'wxt/browser';
import {
  CHAVE_CONEXAO,
  chamarRadar,
  coletarAgora,
  enderecoDoProjeto,
  lerConexao,
  migrarSalvos,
  type Pesos,
} from '../lib/radar';
import { botao, botaoPrincipal, campo, Consulta, useGravar, useRadar } from './comum';

export function Banco() {
  const cliente = useQueryClient();
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [conectado, setConectado] = useState(false);

  useEffect(() => {
    void lerConexao(browser.storage.local).then((conta) => {
      if (!conta) return;
      setUrl(conta.url);
      setToken(conta.token);
      setConectado(true);
    });
  }, []);

  const conectar = useMutation({
    mutationFn: async () => {
      const endereco = enderecoDoProjeto(url);
      if (!endereco) throw new Error('O endereço precisa ser como https://xxxx.supabase.co');
      await browser.storage.local.set({ [CHAVE_CONEXAO]: { url: endereco, token: token.trim() } });
      await chamarRadar(browser.storage.local, { acao: 'estado' });
      return migrarSalvos(browser.storage.local);
    },
    onSuccess: () => {
      setConectado(true);
      void cliente.invalidateQueries({ queryKey: ['radar'] });
    },
    onError: () => setConectado(false),
  });

  return (
    <div className="flex flex-col gap-10">
      <form
        className="flex flex-col gap-3 border-t border-linha pt-8"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          conectar.mutate();
        }}
      >
        <h2 className="text-xl font-bold">Banco no Supabase</h2>
        <label className="flex flex-col gap-2 text-sm">
          Endereço do projeto (SUPABASE_URL)
          <input className={campo} value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} required />
        </label>
        <label className="flex flex-col gap-2 text-sm">
          Token do Radar (RADAR_TOKEN)
          <input className={campo} type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} required />
        </label>
        <p className="text-xs text-suave">Os dois valores estão no arquivo .env do projeto. Não use a chave secreta do Supabase aqui.</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={botaoPrincipal} disabled={conectar.isPending}>
            Salvar e conectar
          </button>
          {conectar.isSuccess && (
            <p role="status" className="text-sm">
              Conectado.{conectar.data > 0 && ` ${conectar.data} itens salvos enviados ao banco.`}
            </p>
          )}
          {conectar.error && <p role="alert" className="text-sm text-destaque">{conectar.error.message}</p>}
        </div>
      </form>
      {conectado && (
        <>
          <Coleta />
          <Palavras />
          <PesosDoSinal />
        </>
      )}
    </div>
  );
}

function Coleta() {
  const cliente = useQueryClient();
  const estado = useRadar({ acao: 'estado' });
  const coletar = useMutation({
    mutationFn: () => coletarAgora(browser.storage.local),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['radar'] }),
  });

  return (
    <section className="flex flex-col items-start gap-3 border-t border-linha pt-8">
      <h2 className="text-xl font-bold">Coleta diária</h2>
      <p className="text-sm text-suave">Roda sozinha todo dia entre 7h e 8h de Brasília.</p>
      <Consulta consulta={estado}>
        {({ ultimaRodada, consumo }) => (
          <div className="text-sm">
            {ultimaRodada ? (
              <p>
                Última rodada em {new Date(ultimaRodada.concluida_em).toLocaleString('pt-BR')}:{' '}
                {ultimaRodada.detalhe.videosNovos} vídeos, {ultimaRodada.detalhe.canaisAtualizados} canais,{' '}
                {ultimaRodada.detalhe.temas} temas{ultimaRodada.detalhe.completa ? '' : ', ainda incompleta'}.
                {ultimaRodada.detalhe.avisos.map((aviso) => (
                  <span key={aviso} className="block text-destaque">{aviso}</span>
                ))}
              </p>
            ) : (
              <p>Nenhuma rodada ainda.</p>
            )}
            <p className="mt-1 text-xs text-suave">
              Cota gasta hoje pela coleta: {consumo.map((c) => `${c.metodo} ${c.unidades}`).join(', ') || 'nada'}.
            </p>
          </div>
        )}
      </Consulta>
      <button type="button" className={botao} disabled={coletar.isPending} onClick={() => coletar.mutate()}>
        {coletar.isPending ? 'Coletando, pode levar 2 minutos…' : 'Coletar agora'}
      </button>
      {coletar.data && !coletar.data.completa && <p className="text-sm">Ainda falta uma parte. Clique de novo para continuar.</p>}
      {coletar.error && <p role="alert" className="text-sm text-destaque">{coletar.error.message}</p>}
    </section>
  );
}

function Palavras() {
  const consulta = useRadar({ acao: 'palavras' });
  const gravar = useGravar();
  const [termo, setTermo] = useState('');
  const [nicho, setNicho] = useState('');
  const [busca, setBusca] = useState('');

  return (
    <section className="flex flex-col gap-3 border-t border-linha pt-8">
      <h2 className="text-xl font-bold">Palavras monitoradas</h2>
      <p className="text-xs text-suave">
        A coleta busca até 30 palavras ativas por dia, fora do Brasil. Cada uma pode virar um tema. Escreva a busca em
        inglês; sem ela, vale a própria palavra.
      </p>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          gravar.mutate(
            { acao: 'gravarPalavra', termo: termo.trim().toLowerCase(), nicho: nicho.trim(), busca: busca.trim(), ativo: true },
            {
              onSuccess: () => {
                setTermo('');
                setBusca('');
              },
            },
          );
        }}
      >
        <input className={campo} aria-label="Palavra" placeholder="Palavra" minLength={2} maxLength={80} required value={termo} onChange={(e) => setTermo(e.target.value)} />
        <input className={campo} aria-label="Busca em inglês" placeholder="Busca em inglês" maxLength={80} value={busca} onChange={(e) => setBusca(e.target.value)} />
        <input className={campo} aria-label="Nicho" placeholder="Nicho" maxLength={80} value={nicho} onChange={(e) => setNicho(e.target.value)} />
        <button type="submit" className={botao} disabled={gravar.isPending}>Adicionar</button>
      </form>
      {gravar.error && <p role="alert" className="text-sm text-destaque">{gravar.error.message}</p>}
      <Consulta consulta={consulta}>
        {(palavras) => (
          <ul className="m-0 list-none p-0">
            {palavras.map((p) => (
              <li key={p.termo} className="flex items-center gap-3 border-t border-linha py-2 text-sm">
                <input type="checkbox" className="accent-destaque" aria-label={`Ativar ${p.termo}`} checked={p.ativo} onChange={(e) => gravar.mutate({ acao: 'gravarPalavra', ...p, ativo: e.target.checked })} />
                <span className="flex-1">
                  {p.termo}
                  {p.busca && <span className="block text-xs text-suave">busca: {p.busca}</span>}
                </span>
                <span className="text-xs text-suave">{p.nicho}</span>
                <button type="button" className="cursor-pointer text-xs underline" onClick={() => gravar.mutate({ acao: 'removerPalavra', termo: p.termo })}>Remover</button>
              </li>
            ))}
          </ul>
        )}
      </Consulta>
    </section>
  );
}

const NOMES: Record<keyof Pesos, string> = {
  trends: 'Trends',
  outliers: 'Outliers',
  autocomplete: 'Autocomplete',
  reddit: 'Reddit',
  tiktok: 'TikTok',
};

function PesosDoSinal() {
  const consulta = useRadar({ acao: 'pesos' });
  return (
    <section className="flex flex-col gap-3 border-t border-linha pt-8">
      <h2 className="text-xl font-bold">Pesos do sinal cruzado</h2>
      <Consulta consulta={consulta}>{(pesos) => (pesos ? <FormularioDePesos inicial={pesos} /> : null)}</Consulta>
    </section>
  );
}

function FormularioDePesos({ inicial }: { inicial: Pesos }) {
  const gravar = useGravar();
  const [pesos, setPesos] = useState(inicial);
  const soma = Object.values(pesos).reduce((a, b) => a + b, 0);

  return (
    <form
      className="flex flex-col items-start gap-3"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        gravar.mutate({ acao: 'gravarPesos', pesos });
      }}
    >
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {(Object.keys(NOMES) as (keyof Pesos)[]).map((fonte) => (
          <label key={fonte} className="flex flex-col gap-1 text-xs">
            {NOMES[fonte]}
            <input type="number" min={0} max={100} required className={`${campo} w-full`} value={Number.isNaN(pesos[fonte]) ? '' : pesos[fonte]} onChange={(e) => setPesos({ ...pesos, [fonte]: e.target.valueAsNumber })} />
          </label>
        ))}
      </div>
      <p className="text-xs text-suave">Soma atual: {Number.isNaN(soma) ? 'n/d' : soma}. Vale a partir da próxima coleta.</p>
      <button type="submit" className={botao} disabled={gravar.isPending}>Salvar pesos</button>
      {gravar.isSuccess && <p role="status" className="text-sm">Pesos salvos.</p>}
      {gravar.error && <p role="alert" className="text-sm text-destaque">{gravar.error.message}</p>}
    </form>
  );
}
