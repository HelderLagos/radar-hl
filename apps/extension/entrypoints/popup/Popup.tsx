import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { Marca } from '../../components/Marca';
import { abrirPainelEmAba, abrirPainelLateral } from '../../lib/abrir';

export function Popup() {
  const [janela, setJanela] = useState<number>();
  const [erro, setErro] = useState<string>();

  useEffect(() => {
    browser.windows
      .getCurrent()
      .then((atual) => setJanela(atual.id))
      .catch((causa: unknown) => setErro(`Não deu para identificar a janela: ${String(causa)}`));
  }, []);

  const executar = (acao: Promise<void>) => {
    acao
      .then(() => window.close())
      .catch((causa: unknown) => setErro(`Não deu para abrir o painel: ${String(causa)}`));
  };

  return (
    <div className="grao">
      <header className="grade border-b border-linha px-5 py-6">
        <Marca />
      </header>
      <main className="flex flex-col gap-2 p-5">
        <button
          type="button"
          className="cursor-pointer bg-destaque px-4 py-3 text-sm font-bold text-texto"
          onClick={() => executar(abrirPainelEmAba())}
        >
          Abrir painel
        </button>
        <button
          type="button"
          className="cursor-pointer border border-linha px-4 py-3 text-sm hover:bg-realce disabled:cursor-default disabled:text-suave"
          disabled={janela === undefined}
          onClick={() => janela !== undefined && executar(abrirPainelLateral(janela))}
        >
          Abrir na lateral
        </button>
        {erro && (
          <p role="alert" className="text-xs text-destaque">
            {erro}
          </p>
        )}
      </main>
      <footer className="px-5 pb-4 text-xs text-suave">Radar HL, by Helder Lagos</footer>
    </div>
  );
}
