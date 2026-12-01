/**
 * Instalador guiado. Pode ser rodado de novo: só refaz o que falta.
 *   Instalar.cmd               instala com perguntas
 *   Instalar.cmd --verificar   só diagnostica, não grava nada nem mostra segredos
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { PassThrough } from 'node:stream';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const arquivoEnv = join(raiz, '.env');
const pastaExtensao = join(raiz, 'apps', 'extension', '.output', 'chrome-mv3');
const windows = process.platform === 'win32';
const { packageManager } = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8'));
const supabaseBin = join('node_modules', '.bin', 'supabase');

const texto = () => (existsSync(arquivoEnv) ? readFileSync(arquivoEnv, 'utf8').replace(/^﻿/, '') : '');
const lerEnv = () => parseEnv(texto());

function gravarEnv(nome, valor) {
  const linhas = (texto() || readFileSync(join(raiz, '.env.example'), 'utf8')).split(/\r?\n/);
  const i = linhas.findIndex((l) => l.startsWith(`${nome}=`));
  if (i >= 0) linhas[i] = `${nome}=${valor}`;
  else linhas.push(`${nome}=${valor}`);
  writeFileSync(arquivoEnv, `${linhas.join('\n').trimEnd()}\n`, { mode: 0o600 });
}

function rodar(comando, opcoes = {}) {
  return spawnSync(comando, { cwd: raiz, shell: true, stdio: 'inherit', ...opcoes });
}
// `npx` evita depender do pnpm no PATH e da política de scripts do PowerShell.
const pnpm = (argumentos) => rodar(`npx --yes ${packageManager} ${argumentos}`);

function exigir(resultado, dica) {
  if (resultado.status !== 0) throw new Error(dica);
}

async function testarYoutube(chave) {
  try {
    const r = await fetch('https://www.googleapis.com/youtube/v3/i18nRegions?part=snippet', {
      headers: { 'X-Goog-Api-Key': chave },
      signal: AbortSignal.timeout(15_000),
    });
    if (r.ok) return { ok: true };
    const corpo = await r.json().catch(() => ({}));
    const motivo = corpo.error?.details?.find((d) => d.reason)?.reason ?? corpo.error?.errors?.[0]?.reason ?? r.status;
    const dicas = {
      API_KEY_INVALID: 'A chave está errada. Copie de novo em Credenciais, sem espaços.',
      SERVICE_DISABLED: 'Ative a YouTube Data API v3 no mesmo projeto da chave.',
      API_KEY_SERVICE_BLOCKED: 'Inclua a YouTube Data API v3 nas restrições da chave. Pode levar 5 minutos para valer.',
      quotaExceeded: 'A cota de hoje acabou. Ela volta à meia-noite da Califórnia.',
    };
    return { ok: false, erro: dicas[motivo] ?? `O Google recusou a chave (${motivo}).` };
  } catch (causa) {
    return { ok: false, erro: `Sem resposta do Google: ${causa.message}` };
  }
}

/** 'conectado', 'token' (publicado, token não confere), 'novo' (sem funções) ou 'fora'. */
async function estadoDoBanco(url, token) {
  try {
    const r = await fetch(`${url}/functions/v1/radar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-radar-token': token || 'ausente' },
      body: JSON.stringify({ acao: 'estado' }),
      signal: AbortSignal.timeout(30_000),
    });
    if (r.ok) return 'conectado';
    if (r.status === 401) return 'token';
    if (r.status === 404) return 'novo';
    return 'fora';
  } catch {
    return 'fora';
  }
}

async function chamar(url, token, funcao, corpo) {
  const r = await fetch(`${url}/functions/v1/${funcao}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-radar-token': token },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(150_000),
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados.erro ?? `O Supabase respondeu ${r.status}.`);
  return dados;
}

function projetoDe(entrada) {
  return /^(?:https:\/\/)?([a-z0-9]{20})\.supabase\.co\/?/.exec(entrada.trim())?.[1];
}

async function verificar() {
  const env = lerEnv();
  let faltas = 0;
  const linha = (ok, nome, detalhe) => {
    if (!ok) faltas += 1;
    console.log(`${ok ? '[ok]   ' : '[falta]'} ${nome}${detalhe ? `: ${detalhe}` : ''}`);
  };
  linha(Number(process.versions.node.split('.')[0]) >= 22, 'Node.js', process.versions.node);
  linha(existsSync(join(raiz, 'node_modules')), 'Dependências');
  linha(existsSync(join(pastaExtensao, 'manifest.json')), 'Extensão compilada', pastaExtensao);
  const youtube = env.YOUTUBE_API_KEY ? await testarYoutube(env.YOUTUBE_API_KEY) : { ok: false, erro: 'não preenchida' };
  linha(youtube.ok, 'Chave do YouTube', youtube.erro);
  linha(Boolean(env.RADAR_TOKEN), 'RADAR_TOKEN no .env');
  const projeto = projetoDe(env.SUPABASE_URL ?? '');
  const estado = projeto ? await estadoDoBanco(`https://${projeto}.supabase.co`, env.RADAR_TOKEN) : 'sem endereço';
  const nomes = {
    conectado: 'respondendo',
    token: 'o token deste computador não confere com o do banco',
    novo: 'as funções ainda não foram publicadas',
    fora: 'não respondeu como esperado, veja no Supabase se o projeto está pausado',
  };
  linha(estado === 'conectado', 'Banco no Supabase', nomes[estado] ?? estado);
  console.log('[ver]   Extensão carregada no Chrome: confira em chrome://extensions');
  return faltas ? 1 : 0;
}

let perguntador;
function abrirPerguntador() {
  perguntador = createInterface({ input: process.stdin, output: process.stdout });
  perguntador.on('SIGINT', () => process.exit(130));
}
const perguntar = async (pergunta) => (await perguntador.question(`${pergunta} `)).trim();
const confirmar = async (pergunta) => /^s/i.test(await perguntar(`${pergunta} (s/n)`));

/** Lê sem mostrar o que foi digitado ou colado. */
async function perguntarSegredo(pergunta) {
  perguntador.close();
  process.stdout.write(`${pergunta} (não aparece na tela): `);
  const mudo = createInterface({ input: process.stdin, output: new PassThrough().resume(), terminal: true });
  mudo.on('SIGINT', () => process.exit(130));
  const valor = (await mudo.question('')).trim();
  mudo.close();
  process.stdout.write('\n');
  abrirPerguntador();
  return valor;
}

function copiar(valor) {
  return windows && spawnSync('clip', { input: valor }).status === 0;
}
function abrir(url) {
  if (windows) spawnSync('explorer.exe', [url]);
}

async function antesDeComecar() {
  console.log(`
== Antes de começar, o que você precisa
- Windows com Google Chrome e internet.
- Conta Google, a mesma do Gmail ou do YouTube. Não precisa ter canal.
- Conta no Supabase, gratuita, em supabase.com. Guarda os dados do seu Radar.
- Uns 20 minutos, e de 5 a 15 palavras do seu nicho.
Não precisa criar a chave do YouTube nem o projeto agora, eu guio cada um.
Suas chaves ficam só neste computador e no seu Supabase. Não mande para ninguém nem cole em chat.`);
  if (!(await confirmar('Já tem conta Google?'))) {
    if (await confirmar('Abrir a página para criar?')) abrir('https://accounts.google.com/signup');
    await perguntar('Enter quando a conta Google estiver pronta.');
  }
  if (!(await confirmar('Já tem conta no Supabase?'))) {
    console.log('Crie com e-mail ou GitHub e, se pedir uma organização, escolha o plano Free.');
    if (await confirmar('Abrir a página para criar?')) abrir('https://supabase.com/dashboard/sign-up');
    await perguntar('Enter quando a conta Supabase estiver pronta.');
  }
}

async function chaveYoutube() {
  const atual = lerEnv().YOUTUBE_API_KEY;
  if (atual && (await testarYoutube(atual)).ok) return console.log('A chave do YouTube já está funcionando.');
  console.log(`
1. Entre com a conta Google que vai ser dona da chave. Não precisa ser a do canal.
2. Crie ou escolha um projeto e ative a YouTube Data API v3.
3. Em Credenciais, crie uma Chave de API. Se perguntar, escolha "Dados públicos".
4. Restrinja a chave só à YouTube Data API v3. Deixe restrições de aplicativo em "Nenhum".
   Não use a chave da API Gemini, que é outra.`);
  if (await confirmar('Abrir a página do Google?')) {
    abrir('https://console.cloud.google.com/apis/library/youtube.googleapis.com');
  }
  for (;;) {
    const chave = await perguntarSegredo('Cole a chave do YouTube');
    if (!/^[\w-]{20,}$/.test(chave)) {
      console.log('Isso não parece uma chave. Cole só a chave.');
      continue;
    }
    const r = await testarYoutube(chave);
    if (r.ok) {
      gravarEnv('YOUTUBE_API_KEY', chave);
      return console.log('A chave funciona.');
    }
    console.log(r.erro);
  }
}

async function banco() {
  let projeto = projetoDe(lerEnv().SUPABASE_URL ?? '');
  if (!projeto) {
    console.log(`
Primeira vez usando o Radar? Crie um projeto:
1. Entre no Supabase e clique em New project.
2. Nome: radar-hl. Em Database password, clique em Generate e guarde a senha com você.
3. Região: South America (São Paulo). Clique em Create new project e espere terminar.
4. Se aparecer uma tela com código de Next.js, ignore e feche.
5. Copie o endereço do projeto (Project URL), como https://xxxx.supabase.co.
Já usa o Radar em outro computador? Cole o endereço do projeto que já existe.
Não precisa da chave secreta do Supabase.`);
    if (await confirmar('Abrir o Supabase?')) abrir('https://supabase.com/dashboard/projects');
    while (!projeto) projeto = projetoDe(await perguntar('Endereço do projeto:'));
    gravarEnv('SUPABASE_URL', `https://${projeto}.supabase.co`);
  }
  const url = `https://${projeto}.supabase.co`;
  console.log(`Projeto: ${projeto}`);
  let estado = await estadoDoBanco(url, lerEnv().RADAR_TOKEN);

  // Publicar com um token novo derrubaria os outros computadores ligados a este banco.
  while (estado === 'token') {
    console.log('Este banco já tem o Radar. Use o RADAR_TOKEN do .env do computador onde ele foi instalado.');
    const token = await perguntarSegredo('Cole o RADAR_TOKEN existente, ou Enter para sair');
    if (!token) throw new Error('Pegue o RADAR_TOKEN do outro computador e rode de novo.');
    if (!/^[0-9a-f]{64}$/.test(token)) {
      console.log('O token tem 64 letras e números.');
      continue;
    }
    estado = await estadoDoBanco(url, token);
    if (estado === 'conectado') gravarEnv('RADAR_TOKEN', token);
  }
  if (estado === 'fora') throw new Error('O banco não respondeu. Veja no Supabase se o projeto está pausado e tente de novo.');
  if (estado === 'conectado') {
    console.log('Conectado ao banco que já existe, nada foi republicado.');
    return { url, novo: false };
  }

  console.log('\nBanco novo. Entre na conta Supabase dona deste projeto.');
  const enxerga = () => {
    const r = rodar(`${supabaseBin} projects list --output json`, { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
    return r.status === 0 && r.stdout.includes(projeto);
  };
  if (!enxerga()) {
    exigir(rodar(`${supabaseBin} login`), 'O login no Supabase não terminou. Rode o instalador de novo.');
    if (!enxerga()) throw new Error('Esta conta Supabase não enxerga o projeto. Confira o endereço no .env e a conta.');
  }
  console.log(`Vou criar tabelas, segredos, duas funções e a coleta diária no projeto ${projeto}.`);
  if (!(await confirmar('Publicar?'))) throw new Error('Publicação cancelada. Nada foi criado no Supabase.');
  exigir(rodar('node scripts/publicar.mjs'), 'A publicação parou no meio. Rode o instalador de novo, ele continua.');
  // Função recém-publicada pode levar alguns segundos para responder.
  for (let i = 0; i < 6 && estado !== 'conectado'; i += 1) {
    await new Promise((r) => setTimeout(r, 5000));
    estado = await estadoDoBanco(url, lerEnv().RADAR_TOKEN);
  }
  if (estado !== 'conectado') throw new Error('Publicou, mas o banco ainda não respondeu. Espere 1 minuto e rode de novo.');
  return { url, novo: true };
}

async function primeiraColeta(url) {
  const token = lerEnv().RADAR_TOKEN;
  console.log('\nPalavras do seu nicho, uma por linha: palavra = busca em inglês. Enter vazio termina.');
  for (;;) {
    const linha = await perguntar('>');
    if (!linha) break;
    const [termo, busca = ''] = linha.split('=').map((p) => p.trim());
    try {
      await chamar(url, token, 'radar', { acao: 'gravarPalavra', termo: termo.toLowerCase(), nicho: '', busca, ativo: true });
    } catch (causa) {
      console.log(`Não gravou: ${causa.message}`);
    }
  }
  if (!(await confirmar('Rodar a primeira coleta agora? Gasta cota do YouTube.'))) return;
  for (let i = 1; i <= 3; i += 1) {
    console.log(`Coletando, parte ${i}, até 2 minutos...`);
    try {
      const r = await chamar(url, token, 'coletar', {});
      if (r.completa) return console.log('Coleta completa.');
    } catch (causa) {
      console.log(`Falhou, vou tentar continuar: ${causa.message}`);
    }
  }
  console.log('Ainda incompleta. No painel, em Configurações, clique em Coletar agora.');
}

async function chrome(url) {
  const env = lerEnv();
  console.log(`
No Chrome, no perfil em que vai usar o YouTube:
1. Digite chrome://extensions na barra de endereço.
2. Ligue o Modo do desenvolvedor.
3. Clique em Carregar sem compactação e cole este caminho:
   ${pastaExtensao}
   Se já estava instalada, clique na seta de recarregar, senão o painel pode ficar preto.
4. Clique no ícone do Radar HL, Abrir painel, Configurações.`);
  for (const [nome, valor] of [
    ['o caminho da extensão', pastaExtensao],
    ['a chave do YouTube, para Salvar e testar chave', env.YOUTUBE_API_KEY],
    ['o endereço do Supabase', url],
    ['o RADAR_TOKEN, para Salvar e conectar', env.RADAR_TOKEN],
  ]) {
    await perguntar(`\nEnter para copiar ${nome}.`);
    console.log(copiar(valor) ? 'Copiado, cole com Ctrl+V.' : 'Não consegui copiar. O valor está no arquivo .env.');
  }
  await perguntar('\nEnter quando tiver colado, para limpar a área de transferência.');
  copiar(' ');
  console.log('Por fim, recarregue as abas do YouTube com F5.');
}

async function instalar() {
  if (!process.stdin.isTTY) throw new Error('Abra o Instalar.cmd com dois cliques, ele precisa fazer perguntas.');
  console.log('Radar HL, instalador. Pode fechar e rodar de novo quando quiser.');
  abrirPerguntador();
  if (!lerEnv().YOUTUBE_API_KEY || !lerEnv().SUPABASE_URL) await antesDeComecar();
  perguntador.close();
  console.log('\n== 1 de 5, dependências');
  exigir(pnpm('install --frozen-lockfile'), 'Falhou ao baixar as dependências. Confira a internet e rode de novo.');
  console.log('\n== 2 de 5, extensão');
  exigir(pnpm('--filter @radar-hl/extension build'), 'A extensão não compilou. Mande o erro acima no chat do Claude.');
  abrirPerguntador();
  console.log('\n== 3 de 5, chave do YouTube');
  await chaveYoutube();
  console.log('\n== 4 de 5, banco');
  const { url, novo } = await banco();
  if (novo) await primeiraColeta(url);
  console.log('\n== 5 de 5, Chrome');
  await chrome(url);
  console.log('\n== Conferência');
  return verificar();
}

try {
  process.exitCode = process.argv.includes('--verificar') ? await verificar() : await instalar();
} catch (causa) {
  console.error(`\n${causa.message}`);
  process.exitCode = 1;
} finally {
  perguntador?.close();
}
