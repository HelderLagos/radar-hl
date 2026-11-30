import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: 'Radar HL',
    description: 'Tendências de vídeo com sinal cruzado, pauta e roteiro.',
    // Fase 0: só o painel lateral. Permissões novas entram com a fase que as usa.
    permissions: ['sidePanel'],
    action: { default_title: 'Radar HL' },
  },
});
