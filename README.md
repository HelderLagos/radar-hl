# Radar HL

Extensão de Chrome com painel próprio para descobrir tendências de vídeo. Uso pessoal.
O escopo completo está em [SPEC.md](SPEC.md).

**Estado:** Fase 2. Card no vídeo e no canal, selos nas capas, coleta diária e as telas Radar de
hoje, Outliers, Concorrentes, Biblioteca e Configurações. Pesquisa e Ideias vêm nas próximas fases.

## Instalar em outro computador (Windows)

1. Baixe o repositório e extraia numa pasta fixa. O Chrome lê a extensão dali.
2. Dê dois cliques em `Instalar.cmd` e siga as perguntas.

Para manter os mesmos dados, informe o `SUPABASE_URL` e o `RADAR_TOKEN` do primeiro computador.
Para dados separados, informe um projeto novo do Supabase. A extensão não usa login do YouTube:
em outra conta ou perfil do Chrome, carregue a extensão e preencha Configurações de novo.

Com o Claude Code aberto nesta pasta, peça "instala o Radar" para ser guiado pelo chat.
`Instalar.cmd --verificar` mostra o que falta, sem gravar nada nem exibir segredos.

## Instalar no Chrome (manual)

```powershell
pnpm install
```

```powershell
pnpm build
```

1. Abra `chrome://extensions`.
2. Ligue o **Modo do desenvolvedor** (canto superior direito).
3. Clique em **Carregar sem compactação** e escolha `apps/extension/.output/chrome-mv3`.
4. Fixe o ícone do Radar HL na barra e clique nele.

Depois de um novo build, clique no botão de recarregar da extensão em `chrome://extensions`.

## Usar

1. Abra o painel em **Configurações**, cole a chave da YouTube Data API v3 e clique em **Salvar e testar chave**.
2. Recarregue as abas do YouTube.

- **Card:** aparece acima da descrição em `youtube.com/watch`. A página de Shorts não tem card.
- **Selo:** vezes a mediana do canal e views por hora. Aparece a partir de 3x, com borda vermelha a
  partir de 10x. Os dois limites mudam em Configurações.
- **Cota:** o consumo do dia aparece em Configurações. A régua de cada canal fica 24 horas em cache.

## Coleta no Supabase (Fase 2)

```powershell
pnpm exec supabase login
```

```powershell
pnpm publicar
```

O segundo comando cria as tabelas, guarda os segredos, publica as funções `coletar` e `radar` e
agenda a coleta para 7h de Brasília. Ele gera o `RADAR_TOKEN` no `.env` se ainda não existir.
`pnpm check:funcoes` e `pnpm test:funcoes` precisam do Deno.

Depois de publicar, abra o painel em **Configurações** e preencha **Banco no Supabase** com o
`SUPABASE_URL` e o `RADAR_TOKEN` do `.env`. Palavras, pesos e **Coletar agora** ficam na mesma tela.
Para acompanhar um canal, abra a página dele no YouTube e clique em **Monitorar canal**.

## Desenvolver

| Comando | O que faz |
|---|---|
| `pnpm dev` | Recarga automática durante o desenvolvimento |
| `pnpm build` | Gera a extensão pronta para carregar |
| `pnpm typecheck` | Confere os tipos |
| `pnpm test` | Roda os testes |

## Segredos

Copie `.env.example` para `.env` e preencha. O `.env` fica fora do Git e nada dele entra na
extensão.

## Pastas

- `apps/extension`: extensão e painel (WXT, React, Tailwind)
- `apps/mcp`: servidor MCP (Fase 4)
- `supabase`: banco e Edge Functions (Fase 2 em diante)
