# Radar HL: escopo da extensão e painel de tendências

Nov 30, 2026 · @Helder Lagos

## Visão

O Radar HL é uma extensão de Chrome com painel próprio que encontra tendências de vídeo cruzando YouTube, Google Trends, Reddit e TikTok, e transforma o achado em pauta e roteiro com o Claude. Uso pessoal, sem venda, sem login de terceiros.

O que resolve:

- **Pauta com dado, não com achismo.** Todo tema sugerido vem com o motivo: onde está subindo, quanto e quem já viralizou com ele.
- **Pesquisa sem sair do YouTube.** Cada vídeo, canal e busca ganha uma camada de números por cima.
- **Do achado ao roteiro em minutos.** Um botão manda o vídeo, os números e os comentários pro Claude, que devolve ângulo, gancho e roteiro.

O diferencial em relação ao vidIQ não é ter mais métrica, é cruzar fontes. O vidIQ olha quase só pro YouTube. O Radar só chama de tendência o que aparece em mais de um lugar ao mesmo tempo.

Nome provisório: Radar HL. Pode trocar sem mexer em nada do escopo.

## Funções

São duas frentes: a camada que aparece por cima do YouTube e o painel próprio, que abre numa aba ou no painel lateral do Chrome quando você clica no ícone.

### Dentro do YouTube (extensão)

| Onde | O que mostra | Equivalente no vidIQ | Fase |
|---|---|---|---|
| Página do vídeo | Card com views por hora, idade, nota de outlier, engajamento, tags, nota de SEO do título e da descrição. Botões: Salvar no Radar, Baixar capa, Remix com Claude | Scorecard, Remix | 1 e 4 |
| Home, busca e sugeridos | Selo em cada capa com o outlier (ex.: 8,4x) e views por hora | Overlay de outliers | 1 |
| Página do canal | Mediana de views, frequência de postagem, top vídeos, botão Monitorar canal | Competitors | 2 |
| Ícone (popup) | Busca rápida de palavra e atalho pro painel | Tools menu | 3 |

### Painel próprio (dashboard)

| Tela | O que faz | Equivalente no vidIQ | Fase |
|---|---|---|---|
| Radar de hoje | Feed diário com os 10 temas que mais subiram, cada um com nota de sinal cruzado e o porquê | Feed / Daily Ideas | 2 |
| Outliers | Grade de capas filtrável por nicho, tamanho de canal, período e formato (Shorts ou longo) | Outliers | 2 |
| Pesquisa de palavra | Autocomplete em árvore, curva do Trends (busca no YouTube), consultas relacionadas, top vídeos e nível de competição | Keyword Research | 3 |
| Concorrentes | Canais monitorados, vídeos novos e outliers de cada um | Competitors | 2 |
| Garimpo de comentários | Dúvidas e pedidos que se repetem nos comentários dos vídeos em alta | Não tem | 4 |
| Biblioteca de capas | Capas salvas com nota, tags e link, pra referência visual | Não tem | 2 |
| Ideias e roteiros | Claude gera títulos, ganchos e roteiro em AIDA a partir do que foi salvo | AI Coach / Scriptwriter | 4 |
| Meu canal (opcional) | Retenção, CTR e origem de tráfego via YouTube Analytics | Analytics | 5 |

Fica de fora de propósito: geração de cortes, criação de capa por IA e publicação automática. São recursos pesados que você já resolve com outras ferramentas.

## Arquitetura

5 fontes, 1 banco, 3 consumidores. Tudo passa pelo Supabase: a coleta enche, a extensão e o Claude leem.

```
YouTube Data API v3   RSS e autocomplete   Google Trends   Reddit   TikTok Creative Center
                                      |
                  Coleta diária (Edge Functions + pg_cron, 7h de Brasília)
                                      |
             Supabase Postgres (canais, vídeos, snapshots diários, temas)
                     |                    |                      |
             Extensão Chrome  ->     Função de IA          Servidor MCP (Vercel, com token)
             card, selos,            Remix, pauta,         7 ferramentas do Radar
             painel com 7 telas      garimpo (Anthropic)              |
                                                           Claude, no seu chat
```

A coleta roda sozinha todo dia e enche o banco. A extensão, a função de IA e o MCP só leem e gravam ali, então nenhuma tela depende de chamar o YouTube na hora, a não ser o card do vídeo aberto.

## Stack

Tudo em TypeScript, num repositório só, com custo perto de zero no plano gratuito das ferramentas. A extensão e o painel são o mesmo app, então não precisa hospedar site.

| Camada | Escolha | Por quê |
|---|---|---|
| Extensão | Chrome Manifest V3 + WXT | Framework de extensão com recarga automática e build pronto pro MV3 |
| Interface | React + Tailwind CSS | Mesmo código serve o card no YouTube, o popup e o painel |
| Painel | Página interna da extensão + Side Panel API do Chrome | Abre em aba cheia ou na lateral, sem servidor |
| Gráficos | Recharts | Curvas de views e do Trends |
| Dados no front | TanStack Query + zod | Cache das chamadas e validação do que chega das APIs |
| Banco | Supabase (Postgres) | Guarda o histórico diário; plano gratuito dá conta de uso pessoal |
| Coleta diária | Supabase Edge Functions + pg_cron | Roda sozinho todo dia de manhã, mesmo com o computador desligado |
| IA na extensão | API da Anthropic (Claude Sonnet) | Botões de Remix, roteiro e garimpo de comentários |
| IA no chat | Servidor MCP próprio (SDK oficial do MCP) na Vercel | Você conversa com o Radar direto no Claude, usando a assinatura que já tem |
| Repositório | GitHub HelderLagos/radar-hl, monorepo com pnpm | Pastas: apps/extension, apps/mcp, supabase |

Chaves e segredos ficam em variáveis de ambiente (.env fora do Git e segredos do Supabase). A extensão nunca carrega a chave da Anthropic direto: ela chama uma Edge Function que guarda a chave.

## Fontes de dados

O YouTube resolve quase tudo de graça. O gargalo é a busca: a Data API libera só 100 buscas por dia, então o Radar busca pouco e monitora muito, por canal e por RSS.

| Fonte | Acesso | O que entrega | Custo e limite |
|---|---|---|---|
| YouTube Data API v3 | Chave de API grátis no Google Cloud | Vídeos, canais, em alta por região (videos.list com chart=mostPopular, regionCode=BR), comentários | 10 mil unidades/dia; videos, channels, playlistItems e commentThreads custam 1 cada; search.list tem cota separada de 100 chamadas/dia |
| RSS do canal | youtube.com/feeds/videos.xml?channel_id=ID | Últimos 15 vídeos de cada canal monitorado | Sem cota |
| Autocomplete do YouTube | suggestqueries.google.com (ds=yt) | O que as pessoas estão digitando agora | Sem cota; endpoint não oficial, pode mudar |
| Google Trends, filtro Pesquisa no YouTube | API oficial em alfa ou SerpApi como plano B | Curva de interesse, consultas em alta, recorte por estado | API oficial só pra testadores aprovados; SerpApi é paga. Confirmar se a API alfa traz o filtro YouTube |
| Reddit | API oficial com app pessoal | Posts subindo nos subreddits do nicho | Grátis pra uso pessoal |
| TikTok Creative Center | Sem API pública; leitura da página ou ator pronto do Apify | Hashtags e sons em alta no Brasil | Frágil; fica pra Fase 5 |
| Capas | i.ytimg.com/vi/ID/maxresdefault.jpg | Capa em alta resolução | Sem cota |
| Legendas de terceiros | Leitura da própria página do vídeo | Transcrição pro Remix e pro roteiro | A Data API só baixa legenda de vídeo seu; esse caminho é não oficial |

**Orçamento diário sugerido:** 30 buscas pros temas do seu nicho, RSS de até 200 canais monitorados, videos.list em lotes de 50 IDs pra atualizar views. Fica bem abaixo das 10 mil unidades.

- [ ] Pedir acesso à API alfa do Google Trends com o caso de uso do Radar

## Fórmulas

São quatro notas, todas calculadas no banco, com pesos editáveis na tela de Configurações. Shorts e vídeos longos sempre são comparados separadamente.

**Outlier:** quantas vezes o vídeo superou o normal do próprio canal.

    Outlier = views do vídeo / mediana de views dos últimos 30 vídeos do mesmo formato

A partir de 3x ganha selo; a partir de 10x, selo vermelho. Usar a mediana, e não a média, impede que um único viral distorça a régua.

**Velocidade:** o ritmo do vídeo comparado ao ritmo normal do canal na mesma idade.

    VPH = views / horas desde a publicação
    Velocidade = VPH do vídeo / VPH mediano do canal nas primeiras 48 h

**Sinal cruzado (0 a 100):** a nota que define o que entra no Radar de hoje.

    S = 35T + 25O + 20A + 10R + 10K

Cada componente vai de 0 a 1: T é o crescimento no Trends em 7 dias, O são os outliers de canais pequenos sobre o tema, A é a presença no autocomplete, R é o Reddit e K é o TikTok. Tema que pontua em uma fonte só fica de fora, por mais alto que esteja.

**Oportunidade de palavra:** demanda dividida pela concorrência.

    Oportunidade = (interesse no Trends x presença no autocomplete)
                   / (log10(mediana de inscritos do top 10) x vídeos sobre o tema nos últimos 30 dias)

**Nota de SEO (0 a 100):** checklist simples que aparece no card do vídeo. Palavra principal nos 40 primeiros caracteres do título; título entre 40 e 70 caracteres; palavra repetida na primeira linha da descrição; descrição com mais de 200 caracteres; capítulos; 5 a 15 tags. Cada item vale pontos, e o card mostra o que está faltando.

## Telas e identidade visual

O Radar usa a identidade do helderlagos.com.br, não a do vidIQ: preto, off-white e vermelho, só Helvetica, cor chapada e grão.

| Elemento | Regra |
|---|---|
| Cores | Fundo #0b0b10, texto #f5f5f5, destaque #e8174a. Vermelho só pro que pede atenção: outlier alto, tema novo, botão principal |
| Tipografia | Helvetica em tudo (fallback: Helvetica Neue, Arial). Números grandes em peso bold |
| Textura | Grão noise leve no fundo do painel e grade milimetrada com cruzes nos cabeçalhos |
| Proibido | Degradê, sombra pesada, emoji na interface, ícone colorido |
| Modo | Painel escuro por padrão; o card dentro do YouTube segue o tema claro ou escuro do próprio YouTube |
| Assinatura | Rodapé discreto: Radar HL, by Helder Lagos |

Telas, na ordem da navegação lateral:

1. **Radar de hoje.** Lista de 10 temas. Cada linha: nota de sinal cruzado em número grande, nome do tema, mini-curva de 7 dias, chips das fontes que confirmam e 3 capas de exemplo. Clique abre o detalhe com os vídeos e o botão Gerar pauta.
2. **Outliers.** Grade de capas em 16:9, selo do outlier no canto, views por hora e tamanho do canal embaixo. Filtros no topo: nicho, inscritos (até 10 mil, 10 a 100 mil, acima), período, formato.
3. **Pesquisa.** Campo grande no topo. Embaixo: árvore do autocomplete, curva do Trends, nota de oportunidade e os 10 vídeos que ranqueiam.
4. **Concorrentes.** Uma linha por canal com mediana de views, último vídeo e o maior outlier dos últimos 30 dias.
5. **Biblioteca.** Capas salvas em mosaico, com tags e nota livre. Botão de exportar seleção como referência.
6. **Ideias.** Lista de pautas geradas, cada uma com título, gancho, roteiro AIDA e o vídeo de origem.
7. **Configurações.** Nichos e palavras monitoradas, canais, pesos do sinal cruzado, chaves de API.

**Card dentro do YouTube:** encaixa acima da descrição, com 4 números em linha (outlier, VPH, engajamento, SEO), tags em chips e os 3 botões. **Selo nas capas:** pílula pequena, fundo preto, número em off-white e borda vermelha quando passa de 10x.

## IA e MCP

A IA entra por dois caminhos: botões dentro da extensão, que usam a API da Anthropic, e um servidor MCP próprio, que deixa você conversar com o Radar direto no Claude.

Botões na extensão (pagos por uso na API, centavos por chamada):

- **Remix com Claude:** manda título, transcrição, números e os 100 comentários mais curtidos. Volta: por que funcionou, 3 ângulos pro seu nicho e 5 títulos.
- **Gerar pauta:** a partir de um tema do Radar, devolve gancho, tensão central e roteiro em AIDA, fechando com "comenta [PALAVRA] que eu te mando".
- **Garimpo de comentários:** agrupa as dúvidas repetidas e devolve cada uma como pauta.

Servidor MCP do Radar (usa a sua assinatura do Claude, sem custo extra de API). Ferramentas:

| Ferramenta | O que faz |
|---|---|
| radar_hoje | Devolve os temas do dia com nota e motivo |
| buscar_outliers | Filtra outliers por nicho, período, formato e tamanho de canal |
| pesquisar_palavra | Autocomplete, Trends, oportunidade e top vídeos de um termo |
| analisar_video | Recebe um link e devolve números, tags e transcrição |
| novidades_concorrentes | Vídeos novos e outliers dos canais monitorados |
| duvidas_comentarios | Perguntas recorrentes nos comentários de um tema |
| salvar_ideia | Grava uma pauta no painel, na tela Ideias |

Com isso, o seu "RADAR DE HOJE" no Claude passa a usar dado do próprio Radar em vez de busca solta na web. O MCP fica na Vercel, protegido por um token que só você tem, e entra no Claude como conector personalizado.

Complemento opcional: o MCP oficial do vidIQ funciona no plano gratuito com créditos limitados. Dá pra conectar os dois e usar o vidIQ só pra volume de busca, que é a parte que o Radar não tem.

## Modelo de dados

Dez tabelas no Postgres do Supabase. As tabelas de snapshot são o que constrói o histórico que o vidIQ tem e você ainda não tem.

| Tabela | Campos principais |
|---|---|
| channels | id, título, inscritos, nicho, monitorado (sim ou não), mediana_views_longo, mediana_views_shorts, atualizado_em |
| videos | id, channel_id, título, publicado_em, duração, formato, tags, url_capa |
| video_snapshots | video_id, coletado_em, views, likes, comentários (uma linha por dia: é daqui que sai a velocidade) |
| keywords | termo, nicho, ativo |
| keyword_snapshots | keyword_id, data, trends_interesse, autocomplete_posicao, videos_30d, mediana_inscritos_top10 |
| signals | tema, fonte, data, valor bruto, valor normalizado |
| topics | tema, data, nota_sinal_cruzado, motivo, vídeos de exemplo |
| saved_items | tipo (vídeo, capa, canal), referência, tags, nota, salvo_em |
| ideas | título, gancho, roteiro, origem, status |
| settings | pesos do sinal cruzado, nichos, limites dos selos |

## Fases de construção

Seis fases, da 0 à 5, cada uma usável sozinha. A numeração bate com a coluna Fase das tabelas de funções. Só se passa pra próxima quando o critério de pronto bate.

- **Fase 0, Base.** Monorepo, WXT, React, Tailwind, tokens de cor e tipografia, Supabase criado, chave da YouTube API no .env.
  - Pronto quando: a extensão carrega no Chrome em modo desenvolvedor e o painel abre vazio com a identidade aplicada.
- **Fase 1, Extensão no YouTube.** Card na página do vídeo, selo de outlier nas capas da home e da busca, baixar capa, salvar item. Mediana do canal calculada na hora e guardada em cache local.
  - Pronto quando: abrir qualquer vídeo mostra os 4 números em menos de 2 segundos e os selos aparecem ao rolar a home.
- **Fase 2, Coleta diária e painel.** Edge Functions de coleta (RSS, em alta BR, buscas do nicho, snapshots), pg_cron às 7h de Brasília, telas Radar de hoje, Outliers, Concorrentes e Biblioteca.
  - Pronto quando: depois de 7 dias rodando, o Radar de hoje lista temas com curva e exemplos.
- **Fase 3, Pesquisa e sinal cruzado.** Autocomplete, Trends (API alfa ou SerpApi), Reddit, nota de oportunidade, tela Pesquisa e popup.
  - Pronto quando: uma busca devolve árvore, curva, nota e top 10 numa tela só.
- **Fase 4, IA e MCP.** Botões Remix, Gerar pauta e Garimpo, tela Ideias, servidor MCP na Vercel conectado ao Claude.
  - Pronto quando: "RADAR DE HOJE" no Claude puxa os temas do próprio Radar e salva a pauta escolhida na tela Ideias.
- **Fase 5, Extras.** TikTok Creative Center e Meu canal via OAuth com a YouTube Analytics API.
  - Pronto quando: o sinal K do TikTok entra na nota e a tela Meu canal mostra retenção e CTR.

## Regras de trabalho

- Uma fase por vez, na ordem de 0 a 5. Ao terminar cada fase, parar, dizer como testar e esperar o ok.
- Stack fixa: TypeScript, monorepo pnpm (apps/extension, apps/mcp, supabase), WXT com Manifest V3, React, Tailwind, Recharts, TanStack Query, zod, Supabase (Postgres, Edge Functions, pg_cron), servidor MCP com o SDK oficial em TypeScript para deploy na Vercel.
- Identidade visual da seção Telas: fundo #0b0b10, texto #f5f5f5, destaque #e8174a, só Helvetica, sem degradê, grão noise leve. Tokens no Tailwind criados na Fase 0.
- Interface toda em português do Brasil. Nunca usar travessão nos textos da interface; usar vírgula.
- Segredos só em .env (no .gitignore) e nos secrets do Supabase. A chave da Anthropic nunca fica na extensão; a extensão chama uma Edge Function.
- Respeitar a cota da YouTube Data API: preferir RSS e playlistItems a search.list, agrupar videos.list em lotes de 50, guardar cache. Registrar o consumo diário numa tabela.
- Endpoints não oficiais (autocomplete, legendas, TikTok) ficam isolados em um módulo próprio, com tratamento de erro, porque podem quebrar.
- Não copiar código, nome, ícones nem textos do vidIQ.
- Commit ao fim de cada fase com mensagem clara. Antes de instalar algo fora da stack, perguntar.

## O que ter em mãos

- Chave da YouTube Data API v3 (Google Cloud Console, projeto novo, API ativada)
- Projeto criado no Supabase (URL e service role key)
- Chave da API da Anthropic (só a partir da Fase 4)
- Conta na Vercel ligada ao GitHub (Fase 4)
- App pessoal no Reddit (Fase 3)

## Ajustes combinados

- Chave do YouTube na Fase 1: digitada em Configurações e guardada só no Chrome (chrome.storage.local), sem ir para o build.
- Salvar no Radar na Fase 1 grava localmente e migra para o Supabase na Fase 2.
- Vitest aprovado para testes, fora da stack original.
- O repositório no GitHub só é criado quando pedido.
- Conferir na Fase 4 como o conector personalizado do Claude aceita a autenticação por token.
- Selo nas capas aparece a partir do limite da seção Fórmulas (3x), ajustável em Configurações. Exige ao menos 5 vídeos na mediana.
- Pontos da nota de SEO: palavra no título 20, tamanho do título 15, palavra na descrição 20, descrição longa 15, capítulos 15, tags 15.
- Palavra principal: a primeira tag que não seja o nome do canal. Sem tag útil, a palavra do título que mais se repete na descrição.
- Formato: link /shorts/ é Short, acima de 3 minutos é longo. Nos demais, vale a lista por formato do canal (UULF e UUSH, não documentadas), com a duração como reserva.
- Fase 2: cada tema é uma palavra monitorada. Como tema de uma fonte só fica de fora, o autocomplete (sinal A) foi adiantado da Fase 3 para somar ao sinal de outliers (O).
- O painel e a extensão acessam o banco só pela função `radar`, com um token pessoal. As tabelas têm RLS sem políticas.
- A nota de velocidade fica para quando houver histórico das primeiras 48 h dos canais.
- Temas e tela Outliers consideram só vídeos em português (idioma declarado ou estimado pelo texto) com ao menos 10 mil views. Canais monitorados entram sempre. A tela abre nos vídeos longos.
- Sinal A: posição do termo nas sugestões ao digitar o começo dele (primeira palavra, ou 4 letras). 1ª vale 1, 10ª vale 0,1.
- Mudança de rumo pedida pelo dono: o Radar procura o que performou fora do Brasil, para remodelar aqui. Substitui o filtro de português: temas e Outliers excluem vídeos em português. Cada palavra tem uma busca em inglês, feita por relevância (região US, 50 resultados). Em alta e autocomplete também usam os EUA. Selos e cards no YouTube não mudam.
