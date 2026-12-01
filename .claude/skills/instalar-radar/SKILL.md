---
name: instalar-radar
description: Guia a instalação, a atualização e o diagnóstico do Radar HL pelo chat. Use quando a pessoa pedir para instalar, configurar, levar para outro computador ou conta, ou quando algo do Radar não funcionar.
---

# Instalar o Radar HL

1. Rode `node scripts/instalar.mjs --verificar`. Se faltar Node, a pessoa deve abrir `Instalar.cmd`.
2. Pergunte só o que muda o caminho: mesmos dados do outro computador ou banco separado?
3. Peça para a pessoa abrir `Instalar.cmd` com dois cliques. Ele faz perguntas e recebe segredos,
   então não o rode por ela. Guie uma etapa por vez.
4. No fim, rode `--verificar` de novo e confirme com a pessoa o card e os selos no YouTube.

## Regras

- Nunca peça chave, token ou senha no chat, nem print que mostre um deles. Não leia nem imprima `.env`.
- Não gere `RADAR_TOKEN` novo para um banco já publicado: desconecta os outros computadores.
- Publicar altera o Supabase. Só com um ok da pessoa, de preferência no terminal dela.

## Problemas conhecidos

| Sintoma | O que fazer |
|---|---|
| `pnpm` não reconhecido | Usar `Instalar.cmd`, que não precisa dele no PATH |
| Painel todo preto | Recarregar a extensão em `chrome://extensions` e reabrir o painel |
| Google mostra "Criar chave da API Gemini" | É outra chave. Usar YouTube Data API v3, "Dados públicos" |
| Chave recusada logo após restringir | Esperar até 5 minutos |
| Nenhum selo | O padrão é 3x. Pôr 0 em Configurações para testar e dar F5 |
| Supabase mostra tela de Next.js | Ignorar, só o endereço do projeto interessa |
| Chave `sb_` no campo do token | O campo pede o `RADAR_TOKEN` do `.env` |
| Publicação parou no meio | Rodar o instalador de novo |
| Coleta incompleta ou lenta | Clicar em Coletar agora, ela continua de onde parou |
| Poucos temas ou fora do assunto | Ajustar palavras e busca em inglês, e monitorar canais de referência |
