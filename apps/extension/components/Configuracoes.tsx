import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { browser } from 'wxt/browser';
import { gravarConfiguracoes, lerConfiguracoes } from '../lib/configuracoes';
import { COTA_DIARIA, lerConsumo, type Consumo } from '../lib/consumo';
import { pedir } from '../lib/mensagens';
import type { Configuracoes as Valores } from '../lib/tipos';

const botao = 'cursor-pointer border border-linha px-4 py-2.5 text-sm hover:bg-realce disabled:cursor-default disabled:text-suave';
const campo = 'w-full border border-linha bg-transparent px-3 py-2.5 text-sm';

export function Configuracoes() {
  const [valores, setValores] = useState<Valores>();
  const [consumo, setConsumo] = useState<Consumo>();
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean }>();
  const [ocupado, setOcupado] = useState(false);

  const atualizarConsumo = useCallback(() => {
    void lerConsumo(browser.storage.local, Date.now()).then(setConsumo);
  }, []);

  useEffect(() => {
    lerConfiguracoes(browser.storage.local)
      .then(setValores)
      .catch((causa: unknown) => setAviso({ texto: `Não deu para ler os ajustes: ${String(causa)}`, erro: true }));
    atualizarConsumo();
    browser.storage.onChanged.addListener(atualizarConsumo);
    return () => browser.storage.onChanged.removeListener(atualizarConsumo);
  }, [atualizarConsumo]);

  if (!valores) {
    return <p className="text-sm text-suave">{aviso?.texto ?? 'Carregando ajustes…'}</p>;
  }

  const mudar = (parte: Partial<Valores>) => setValores({ ...valores, ...parte });

  const executar = async (acao: () => Promise<{ texto: string; erro: boolean }>) => {
    setOcupado(true);
    setAviso(undefined);
    try {
      setAviso(await acao());
    } catch (causa) {
      setAviso({ texto: `Não deu certo: ${String(causa)}`, erro: true });
    } finally {
      setOcupado(false);
    }
  };

  const salvar = (evento: FormEvent) => {
    evento.preventDefault();
    void executar(async () => {
      await gravarConfiguracoes(browser.storage.local, valores);
      return { texto: 'Ajustes salvos. Recarregue as abas do YouTube.', erro: false };
    });
  };

  const testar = () =>
    executar(async () => {
      await gravarConfiguracoes(browser.storage.local, valores);
      const r = await pedir({ tipo: 'testarChave' });
      return r.ok
        ? { texto: 'A chave funciona. Recarregue as abas do YouTube.', erro: false }
        : { texto: r.falha.mensagem, erro: true };
    });

  const limpar = () =>
    executar(async () => {
      const r = await pedir({ tipo: 'limparCache' });
      return r.ok
        ? { texto: `Cache limpo, ${r.valor} registros removidos.`, erro: false }
        : { texto: r.falha.mensagem, erro: true };
    });

  return (
    <form onSubmit={salvar} className="flex max-w-xl flex-col gap-10">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-xl font-bold">Chave do YouTube</legend>
        <label className="flex flex-col gap-2 text-sm">
          YouTube Data API v3
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            className={campo}
            value={valores.chaveYoutube}
            onChange={(e) => mudar({ chaveYoutube: e.target.value })}
          />
        </label>
        <p className="text-xs text-suave">
          Fica guardada só neste Chrome. Crie em console.cloud.google.com: novo projeto, ative a YouTube Data
          API v3 e gere uma chave de API.
        </p>
        <div>
          <button type="button" className={botao} disabled={ocupado || !valores.chaveYoutube.trim()} onClick={() => void testar()}>
            Salvar e testar chave
          </button>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-xl font-bold">Selos nas capas</legend>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-destaque"
            checked={valores.selosAtivos}
            onChange={(e) => mudar({ selosAtivos: e.target.checked })}
          />
          Mostrar selos
        </label>
        <div className="grid grid-cols-2 gap-4">
          <Limite
            rotulo="Mostrar a partir de (x)"
            valor={valores.seloAPartirDe}
            aoMudar={(seloAPartirDe) => mudar({ seloAPartirDe })}
          />
          <Limite
            rotulo="Borda vermelha a partir de (x)"
            valor={valores.seloDestaqueEm}
            aoMudar={(seloDestaqueEm) => mudar({ seloDestaqueEm })}
          />
        </div>
        <p className="text-xs text-suave">
          Use 0 no primeiro campo para ver o selo em todas as capas. Canais com menos de 5 vídeos no formato não
          recebem selo.
        </p>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={ocupado} className="cursor-pointer bg-destaque px-5 py-2.5 text-sm font-bold disabled:opacity-60">
          Salvar ajustes
        </button>
        {aviso && (
          <p role={aviso.erro ? 'alert' : 'status'} className={`text-sm ${aviso.erro ? 'text-destaque' : ''}`}>
            {aviso.texto}
          </p>
        )}
      </div>

      <section className="flex flex-col gap-3 border-t border-linha pt-8">
        <h2 className="text-xl font-bold">Cota de hoje</h2>
        <p className="text-4xl font-bold tabular-nums">
          {(consumo?.total ?? 0).toLocaleString('pt-BR')}
          <span className="text-base font-normal text-suave"> de {COTA_DIARIA.toLocaleString('pt-BR')} unidades</span>
        </p>
        <p className="text-xs text-suave">
          Conta só o que esta extensão gastou.{' '}
          {Object.entries(consumo?.porMetodo ?? {})
            .map(([metodo, unidades]) => `${metodo}: ${unidades}`)
            .join(', ')}
        </p>
        <div>
          <button type="button" className={botao} disabled={ocupado} onClick={() => void limpar()}>
            Limpar cache
          </button>
        </div>
      </section>
    </form>
  );
}

function Limite({ rotulo, valor, aoMudar }: { rotulo: string; valor: number; aoMudar: (n: number) => void }) {
  return (
    <label className="flex flex-col justify-between gap-2 text-sm">
      {rotulo}
      <input
        type="number"
        min={0}
        step={0.5}
        required
        className={campo}
        value={Number.isNaN(valor) ? '' : valor}
        onChange={(e) => aoMudar(e.target.valueAsNumber)}
      />
    </label>
  );
}
