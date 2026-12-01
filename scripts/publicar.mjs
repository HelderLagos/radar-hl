/**
 * Publica o banco, os segredos e as funções no seu projeto Supabase.
 * Precisa de `pnpm exec supabase login` feito antes. Nenhum segredo é impresso.
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const raiz = new URL('..', import.meta.url);
const arquivoEnv = new URL('.env', raiz);
const ler = () => parseEnv(readFileSync(arquivoEnv, 'utf8').replace(/^﻿/, ''));

if (!ler().RADAR_TOKEN) {
  appendFileSync(
    arquivoEnv,
    `\n# Token pessoal do Radar, usado pelo painel e pela coleta. Gerado por pnpm publicar.\nRADAR_TOKEN=${randomBytes(32).toString('hex')}\n`,
  );
  console.log('RADAR_TOKEN gerado e gravado no .env.');
}

const env = ler();
for (const nome of ['SUPABASE_URL', 'YOUTUBE_API_KEY', 'RADAR_TOKEN']) {
  if (!env[nome]) throw new Error(`Preencha ${nome} no .env.`);
}
const url = env.SUPABASE_URL.replace(/\/$/, '');
const projeto = new URL(url).hostname.split('.')[0];

function supabase(passo, argumentos) {
  console.log(`\n== ${passo}`);
  const { status } = spawnSync(`${join('node_modules', '.bin', 'supabase')} ${argumentos}`, {
    cwd: raiz,
    shell: true,
    stdio: 'inherit',
    env: { ...process.env, RADAR_URL: url, RADAR_TOKEN: env.RADAR_TOKEN },
  });
  if (status !== 0) throw new Error(`Falhou em: ${passo}`);
}

supabase('Ligar ao projeto', `link --project-ref ${projeto}`);
supabase('Criar tabelas, Vault e agendamento', 'db push --remote');

const pasta = mkdtempSync(join(tmpdir(), 'radar-'));
try {
  const segredos = join(pasta, 'funcoes.env');
  writeFileSync(segredos, `YOUTUBE_API_KEY=${env.YOUTUBE_API_KEY}\nRADAR_TOKEN=${env.RADAR_TOKEN}\n`, { mode: 0o600 });
  supabase('Guardar segredos das funções', `secrets set --env-file "${segredos}"`);
} finally {
  rmSync(pasta, { recursive: true, force: true });
}

supabase('Publicar as funções', 'functions deploy --use-api');
console.log('\nPublicado. A coleta roda todo dia entre 7h e 8h de Brasília.');
