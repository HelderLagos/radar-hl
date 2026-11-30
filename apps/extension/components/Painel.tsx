import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ComponentType } from 'react';
import { TELAS, telaDoHash, type Tela } from '../lib/telas';
import { Banco } from './Banco';
import { Biblioteca } from './Biblioteca';
import { Concorrentes } from './Concorrentes';
import { Configuracoes } from './Configuracoes';
import { LimiteDeErro } from './LimiteDeErro';
import { Marca } from './Marca';
import { Outliers } from './Outliers';
import { RadarDeHoje } from './RadarDeHoje';

/** Os dados mudam uma vez por dia: 1 minuto de cache basta e evita chamadas repetidas. */
const consultas = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: false } } });

const CONTEUDO: Partial<Record<Tela['id'], ComponentType>> = {
  radar: RadarDeHoje,
  outliers: Outliers,
  concorrentes: Concorrentes,
  biblioteca: Biblioteca,
  configuracoes: () => (
    <div className="flex max-w-xl flex-col gap-10">
      <Configuracoes />
      <Banco />
    </div>
  ),
};

function useTela(): Tela {
  const [tela, setTela] = useState(() => telaDoHash(window.location.hash));
  useEffect(() => {
    const atualizar = () => setTela(telaDoHash(window.location.hash));
    window.addEventListener('hashchange', atualizar);
    return () => window.removeEventListener('hashchange', atualizar);
  }, []);
  useEffect(() => {
    document.title = `${tela.nome}, Radar HL`;
  }, [tela]);
  return tela;
}

/** Mesmo painel na aba e no painel lateral. Abaixo de 768 px a navegação vai para o topo. */
export function Painel() {
  const tela = useTela();
  const Conteudo = CONTEUDO[tela.id];

  return (
    <QueryClientProvider client={consultas}>
    <div className="grao flex min-h-screen flex-col md:flex-row">
      <aside className="border-b border-linha md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-r md:border-b-0">
        <div className="px-5 py-5">
          <Marca />
        </div>
        <nav aria-label="Telas" className="flex flex-wrap md:block">
          {TELAS.map((item, indice) => {
            const ativa = item.id === tela.id;
            return (
              <a
                key={item.id}
                href={`#/${item.id}`}
                aria-current={ativa ? 'page' : undefined}
                className={`flex items-baseline gap-3 border-b-2 px-5 py-3 text-sm whitespace-nowrap md:border-b-0 md:border-l-2 ${
                  ativa
                    ? 'border-texto bg-realce font-bold text-texto'
                    : 'border-transparent text-suave hover:bg-realce hover:text-texto'
                }`}
              >
                <span className="hidden w-5 text-xs tabular-nums md:inline">
                  {String(indice + 1).padStart(2, '0')}
                </span>
                {item.nome}
              </a>
            );
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="grade border-b border-linha px-5 py-10 md:px-10 md:py-14">
          <h1 className="text-3xl font-bold tracking-tight md:text-5xl">{tela.nome}</h1>
          <p className="mt-3 max-w-xl text-sm text-suave md:text-base">{tela.resumo}</p>
        </header>

        <main className="flex-1 px-5 py-8 md:px-10">
          <LimiteDeErro key={tela.id}>
            {Conteudo ? (
              <Conteudo />
            ) : (
              <section className="flex flex-col gap-2 border border-dashed border-linha p-6 md:p-10">
                <p className="text-4xl font-bold text-suave tabular-nums">Fase {tela.fase}</p>
                <p className="max-w-md text-sm md:text-base">{tela.vazio}</p>
              </section>
            )}
          </LimiteDeErro>
        </main>

        <footer className="px-5 py-5 text-xs text-suave md:px-10">Radar HL, by Helder Lagos</footer>
      </div>
    </div>
    </QueryClientProvider>
  );
}
