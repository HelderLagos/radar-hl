import { Component, type ReactNode } from 'react';
import { browser } from 'wxt/browser';

/**
 * Uma tela que quebra não pode apagar o painel inteiro. A causa mais comum é a extensão
 * recompilada e ainda não recarregada: páginas novas rodando com as permissões antigas.
 */
export class LimiteDeErro extends Component<{ children: ReactNode }, { erro: string | null }> {
  override state: { erro: string | null } = { erro: null };

  static getDerivedStateFromError(causa: unknown) {
    return { erro: causa instanceof Error ? causa.message : String(causa) };
  }

  override render() {
    if (this.state.erro === null) return this.props.children;
    return (
      <section role="alert" className="flex max-w-xl flex-col items-start gap-3 border border-destaque p-6">
        <h2 className="text-xl font-bold">Esta tela não abriu</h2>
        <p className="text-sm">
          Se a extensão foi atualizada há pouco, recarregue. Esta aba vai fechar, depois é só abrir o painel de
          novo.
        </p>
        <button
          type="button"
          className="cursor-pointer bg-destaque px-5 py-2.5 text-sm font-bold"
          onClick={() => browser.runtime.reload()}
        >
          Recarregar extensão
        </button>
        <p className="text-xs break-all text-suave">Detalhe: {this.state.erro}</p>
      </section>
    );
  }
}
