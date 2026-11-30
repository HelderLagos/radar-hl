import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { migrarSalvos, type Salvo } from '../lib/radar';
import { paraMarkdown } from '../lib/referencia';
import { Aviso, botao, botaoPrincipal, campo, capaDe, Consulta, Erro, linkDe, useGravar, useRadar } from './comum';

export function Biblioteca() {
  const consulta = useRadar({ acao: 'salvos' });
  const cliente = useQueryClient();
  const [falha, setFalha] = useState<unknown>();
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  const [filtro, setFiltro] = useState('');

  useEffect(() => {
    // Itens salvos antes de o banco existir sobem aqui.
    migrarSalvos(browser.storage.local)
      .then(async (total) => {
        if (total) await cliente.invalidateQueries({ queryKey: ['radar'] });
      })
      .catch(setFalha);
  }, [cliente]);

  return (
    <Consulta consulta={consulta}>
      {(todos) => {
        // Itens do tipo canal não têm capa.
        const capas = todos.filter((item) => item.tipo !== 'canal');
        const procura = filtro.trim().toLowerCase();
        const visiveis = procura
          ? capas.filter((i) => [i.titulo, i.canal, i.nota, ...i.tags].join(' ').toLowerCase().includes(procura))
          : capas;
        const escolhidos = capas.filter((i) => marcados.has(i.referencia));

        const exportar = () => {
          const url = URL.createObjectURL(new Blob([paraMarkdown(escolhidos)], { type: 'text/markdown' }));
          const link = Object.assign(document.createElement('a'), { href: url, download: 'radar-hl-referencias.md' });
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1_000);
        };

        return capas.length === 0 ? (
          <>
            {falha !== undefined && <Erro causa={falha} />}
            <Aviso titulo="Nada salvo ainda">Use Salvar no Radar no card de um vídeo ou na tela de Outliers.</Aviso>
          </>
        ) : (
          <div className="flex flex-col gap-6">
            {falha !== undefined && <Erro causa={falha} />}
            <div className="flex flex-wrap items-center gap-3">
              <input className={`${campo} min-w-64`} placeholder="Filtrar por título, tag ou nota" aria-label="Filtrar" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
              <button type="button" className={botaoPrincipal} disabled={!escolhidos.length} onClick={exportar}>
                Exportar seleção ({escolhidos.length})
              </button>
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-x-5 gap-y-8">
              {visiveis.map((item) => (
                <Item
                  key={`${item.tipo}-${item.referencia}`}
                  item={item}
                  marcado={marcados.has(item.referencia)}
                  aoMarcar={(sim) => {
                    const novos = new Set(marcados);
                    if (sim) novos.add(item.referencia);
                    else novos.delete(item.referencia);
                    setMarcados(novos);
                  }}
                />
              ))}
            </div>
          </div>
        );
      }}
    </Consulta>
  );
}

function Item({ item, marcado, aoMarcar }: { item: Salvo; marcado: boolean; aoMarcar: (sim: boolean) => void }) {
  const gravar = useGravar();
  const [tags, setTags] = useState(item.tags.join(', '));
  const [nota, setNota] = useState(item.nota);
  const mudou = tags !== item.tags.join(', ') || nota !== item.nota;

  const salvar = () =>
    gravar.mutate({
      acao: 'salvar',
      item: {
        tipo: item.tipo,
        referencia: item.referencia,
        titulo: item.titulo,
        canal: item.canal,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        nota,
        salvoEm: new Date(item.salvo_em).toISOString(),
      },
    });

  return (
    <article className="flex flex-col gap-2">
      <a href={linkDe(item.referencia)} target="_blank" rel="noreferrer">
        <img src={capaDe(item.referencia)} alt={item.titulo} loading="lazy" className="aspect-video w-full object-cover" />
      </a>
      <label className="flex items-start gap-2 text-sm font-bold">
        <input type="checkbox" className="mt-1 accent-destaque" checked={marcado} onChange={(e) => aoMarcar(e.target.checked)} />
        <span className="line-clamp-2">{item.titulo}</span>
      </label>
      <p className="text-xs text-suave">{item.canal}</p>
      <input className={`${campo} !text-xs`} aria-label="Tags, separadas por vírgula" placeholder="Tags, separadas por vírgula" value={tags} onChange={(e) => setTags(e.target.value)} />
      <textarea className={`${campo} !text-xs`} rows={2} aria-label="Nota" placeholder="Nota" value={nota} onChange={(e) => setNota(e.target.value)} />
      <div className="flex gap-2">
        <button type="button" className={`${botao} !py-1.5 !text-xs`} disabled={!mudou || gravar.isPending} onClick={salvar}>
          Guardar nota
        </button>
        <button type="button" className={`${botao} !py-1.5 !text-xs`} disabled={gravar.isPending} onClick={() => gravar.mutate({ acao: 'remover', tipo: item.tipo, referencia: item.referencia })}>
          Remover
        </button>
      </div>
      {gravar.error && <p role="alert" className="text-xs text-destaque">{gravar.error.message}</p>}
    </article>
  );
}
