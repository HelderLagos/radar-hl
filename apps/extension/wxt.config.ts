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
    // Cada permissão entra com a fase que a usa.
    permissions: ['sidePanel', 'storage', 'downloads'],
    host_permissions: ['https://www.googleapis.com/youtube/*', 'https://i.ytimg.com/*'],
    action: { default_title: 'Radar HL' },
  },
});
