# Radar HL

Extensão de Chrome com painel próprio para descobrir tendências de vídeo. Uso pessoal.
O escopo completo está em [SPEC.md](SPEC.md).

**Estado:** Fase 0 (base). O painel abre com a identidade aplicada e as 7 telas vazias.

## Instalar no Chrome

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
