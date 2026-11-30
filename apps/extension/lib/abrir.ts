import { browser } from 'wxt/browser';

export async function abrirPainelEmAba(): Promise<void> {
  await browser.tabs.create({ url: browser.runtime.getURL('/dashboard.html') });
}

/** O Chrome só aceita esta chamada direto de um clique, por isso o windowId vem pronto. */
export async function abrirPainelLateral(windowId: number): Promise<void> {
  await browser.sidePanel.open({ windowId });
}
