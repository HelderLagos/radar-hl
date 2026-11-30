import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/theme.css';

export function montar(conteudo: ReactNode): void {
  const raiz = document.getElementById('root');
  if (!raiz) throw new Error('Elemento #root ausente na página.');
  createRoot(raiz).render(<StrictMode>{conteudo}</StrictMode>);
}
