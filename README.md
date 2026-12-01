# Radar HL

Extensão de Chrome com painel próprio para descobrir tendências de vídeo. Uso pessoal.
O escopo completo está em [SPEC.md](SPEC.md).

**Estado:** Fase 2. Card no vídeo e no canal, selos nas capas, coleta diária e as telas Radar de
hoje, Outliers, Concorrentes, Biblioteca e Configurações. Pesquisa e Ideias vêm nas próximas fases.

## Antes de instalar

| Você precisa | Para quê | Custo |
|---|---|---|
| Windows e Google Chrome | Rodar a extensão | Grátis |
| Conta Google | Criar a chave da YouTube Data API. Não precisa ter canal | Grátis |
| Conta no [Supabase](https://supabase.com) | Guardar os dados do seu Radar | Plano gratuito |
| 5 a 15 palavras do seu nicho | Dizer o que o Radar procura | |
| Claude Code (opcional) | Ser guiado pelo chat | Depende do seu plano |

Não tem alguma conta, chave ou projeto? O instalador guia a criação. Cada pessoa usa as próprias contas.
**Nunca cole chaves, tokens ou senhas no chat, nem mande print com elas.**

## Instalar pelo chat do Claude

Abra o Claude Code no aplicativo do seu computador e cole:

```text
Quero instalar o Radar HL: https://github.com/HelderLagos/radar-hl
Baixe o projeto numa pasta fixa do meu computador, leia o README.md e o arquivo
.claude/skills/instalar-radar/SKILL.md e me guie em português, uma etapa por vez.
Antes de começar, me diga o que preciso ter e pergunte o que já tenho.
O que faltar, me ensine a criar. Não peça minhas chaves ou senhas no chat:
quando chegar nessa parte, me mande abrir o Instalar.cmd.
Me peça confirmação antes de instalar programas ou publicar algo.
```

Precisa ser o Claude Code no computador. O chat comum do Claude não acessa suas pastas.

## Instalar sem o Claude (Windows)

1. Clique em **Code**, **Download ZIP** e extraia numa pasta fixa. O Chrome lê a extensão dali.
2. Dê dois cliques em `Instalar.cmd` e siga as perguntas.

`Instalar.cmd --verificar` mostra o que falta, sem gravar nada nem exibir segredos.

Para usar os mesmos dados em outro computador seu, informe o `SUPABASE_URL` e o `RADAR_TOKEN` do primeiro.
A extensão não usa login do YouTube: em outro perfil do Chrome, carregue-a e preencha Configurações de novo.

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
