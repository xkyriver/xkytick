# XkyTick

Timed tasks for parents and kids, as an installable web app in European Portuguese and English. The parent starts a task, the child watches the clock and taps “I’m done!”, and the parent reviews it and gives the points. Running out of time never changes the points by itself.

- **See it:** [xkytick.xkyriver.com](https://xkytick.xkyriver.com/), with two small screens to try. Each family has its own space; new ones can register while registrations are open.
- **Try it on your computer:** `npm install`, then `npm run lab`. It opens an empty family with fictional data, without accounts or keys. Needs Node.js 22 or later.
- **Run your own:** [SETUP.md](SETUP.md) explains how to publish it on your own Cloudflare account, with your own Google sign-in and alert keys. Change the address and the public ids in `wrangler.jsonc`.
- **Built with** Svelte, TypeScript, Vite and one Cloudflare Worker with a SQLite Durable Object per family, and one small directory that knows which account has which.
- **License:** [AGPL-3.0](LICENSE) for the code. The picture of xkyriver (`public/about/xkyriver.webp`) is not covered by it.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | The app with hot reload, on port 5176 (it needs `npm run dev:worker` for the data) |
| `npm run check`, `npm test`, `npm run build` | Types, unit tests, build |
| `npm run verify` | Everything above plus the end-to-end and whole-system tests |
| `npm run deploy` | Verifies, publishes and tags. Only with the owner's go-ahead; the steps are in [SETUP.md](SETUP.md) |

The rest of this page is the original plan, in Portuguese.

## Plano da versão familiar

**Estado** — Versão 0.1.0 publicada em instalação de teste a 19/12/2026 (versão do Worker 05be43be), com autorização do proprietário. As correções das oito revisões independentes foram publicadas a 20/12/2026, também com autorização do proprietário (versão do Worker de0e11dc, interface `index-DGMulFe9.js`, commit de referência 246584e). As correções da revisão conjunta review-01 (F1–F4) e as de ecrã aceso, som, sessão e agenda foram publicadas a 22/12/2026, com autorização do proprietário (versão do Worker 9c900b1d, interface `index-CIqYS9JN.js`, commit b08d00d). O botão de atualização e os acertos de ecrã no telemóvel seguiram no mesmo dia, também com autorização (versão do Worker d423ec7d, interface `index-DFFb815f.js`, commit 0846f6a). Seguiu-se, também com autorização, avaliar e iniciar tarefas com um toque (versão do Worker 3b7cc58c, interface `index-Bc7TG9SI.js`, commit 4f8c498). Seguiram-se os temas e a visão geral da criança, a troca de pontos por tempo e a biblioteca inicial (versão do Worker bae1d3a7, interface `index-C21V0Reb.js`, commit 2b67cc6). Depois vieram sete temas anime (versão do Worker 557646f9, interface `index-3aJao1M1.js`, commit 9419e89). Os personagens ganharam um espaço próprio e o tema Magia saiu (versão do Worker 64be61d6, interface `index-Bp_ucelk.js`, commit 1dd8c08). Depois, a criança passou a poder voltar ao início ao terminar e o zoom ficou bloqueado (versão do Worker 2e179d05, interface `index-BONGl38i.js`, commit cc0e317). A 0.2.0 foi a primeira com número próprio (versão do Worker e58502ff, interface `index-De3URaFV.js`, commit 366cbaf). A 0.3.0 trouxe o logo novo (versão do Worker 1b6cd23b, interface `index-BFZgHG8u.js`, commit 3909844). A 0.4.0 trouxe a ordem e os grupos das tarefas (versão do Worker 092e3d3e, interface `index-BAqRRlJ9.js`, commit 61bc7c9). A 0.5.0 arrumou as definições (versão do Worker 12fea561, interface `index-D3DI-VkX.js`, commit 1cac571). A 0.5.1 pôs o foguete no topo do ecrã do pai (versão do Worker 629c21d7, interface `index-Dk6Pvhed.js`, commit 7f39ef1). A 0.6.0 trouxe as cores do logo, a 28/12/2026 (versão do Worker 9d555a2d, interface `index-CR2nY1Lo.js`, commit 9119271). A 0.7.0 trouxe a página de apresentação e a correção do ecrã vazio após uma publicação, no mesmo dia (versão do Worker 4e1747fa, interface `app-BjCVZg4u.js`, commit 0fc9d93). A versão 0.8.0, também de 28/12/2026, preparou a app para outras famílias, com os registos fechados (versão do Worker d25d6aff, interface `app-DRF2cC2W.js`, commit b7fd0ad). Na 0.8.1, de 29/12/2026, o cartão da tarefa passou a ter a cor do tema da criança (versão do Worker 3509bf84, interface `app-Cz_hP7SK.js`, commit fcd3ede). A versão atual é a 0.17.2, de 01/01/2027, que no telemóvel abre a app de email para reportar um problema (versão do Worker 27b46da1, interface `app-DBJnALqj.js`, commit 04868aa). O proprietário abriu os registos a todas as famílias a 31/12/2026, até 50. Antes dela, a 0.17.1 (89ccbe3c, commit 6260454), em que a Google pergunta que conta usar ao abrir o Gmail, a 0.17.0 (684fdb6b, commit 0fb7fb9), com «Sobre» nas Definições e só as novidades por ver depois de uma atualização, a 0.16.1 (a604d335, commit 7e37172), que segue mais de perto as convenções das apps XKYRIVER, a 0.16.0 (d067f83e, commit b55cef3), que mostra frases a mudar enquanto carrega, a 0.15.0 (bcf3d620, commit 03e84be), que permite recuperar uma família a partir do histórico de 30 dias da Cloudflare, a 0.14.0 (1a5c0b86, commit a565689), alinhada com as convenções de todas as apps XKYRIVER, a 0.12.1 (08176db9, commit e374b5d), com «Terminar sessão» no fundo das Definições, a 0.12.0 (6d056858, commit 34898af), que permite apagar uma criança, avisa de alterações aos termos e indica o responsável nas páginas legais, a 0.11.0 (92602aae, commit 65dabf9), com a procura de tarefas, e a 0.10.0, do mesmo dia, em que a Biblioteca mostra o que está em uso e por usar; os registos estavam fechados (versão do Worker 06eae0a8, interface `app-BweCfqUO.js`, commit f62cf0f). A anterior é a 0.9.0, do mesmo dia, em que cada criança usa um guardião e já não há texto livre; os registos estão fechados (versão do Worker 1d993cf2, interface `app-CtBS555V.js`, commit 2c00877). Antes dela, a 0.8.2, do mesmo dia, em que as tarefas e rotinas de exemplo mudam de nome com a língua do pai; os registos estavam fechados (versão do Worker 89e13e0b, interface `app-CDg8hc9i.js`, commit 0306fe2). O ambiente de QA está configurado, mas não publicado. Falta testar nos telemóveis. Ver [alterações por versão](CHANGELOG.md), [instalação](SETUP.md), [verificação](VERIFICATION.md) e [decisões pendentes](DECISIONS.md).

O pai inicia ou agenda pequenas tarefas. A criança acompanha o tempo e toca em «Já terminei!». O pai verifica, decide e, se quiser, inicia a etapa seguinte. As duas instalações mostram o mesmo saldo e o histórico de cada mudança. A rotina foi pensada para uma criança de 8 anos conseguir voltar à tarefa depois de olhar brevemente para o ecrã.

## Um pequeno-almoço de 10 minutos

O pai escolhe o valor 2. Às 08:00 inicia a tarefa. Se a criança só a abrir às 08:02, já passaram dois minutos. Às 08:10 o servidor dispara o aviso de fim para ambos se a tarefa continuar em curso. Às 08:12 a criança toca em «Já terminei!». O relógio fica nos 12 minutos e o pai recebe o pedido de avaliação.

Se o pai avaliar às 08:30, a proposta mantém-se em −2. Se a criança tivesse parado às 08:20 em ponto, também seria −2. Só depois das 08:20 passa a −4 e só depois das 08:30 passa a −6. Em todos os casos, o saldo só muda depois da decisão do pai. Pode também devolver a tarefa para continuar a partir do tempo guardado ou escolher uma avaliação neutra. «Avaliar e iniciar a próxima» avança a rotina uma única vez.

## Por onde começar

| Documento | Serve para |
| --- | --- |
| [Requisitos e exemplos](REQUIREMENTS.md) | Entender o funcionamento acordado, a pontuação e as exceções |
| [Plano de desenvolvimento](DEVELOPMENT_PLAN.md) | Organizar a implementação em seis fases com resultados verificáveis |
| [Arquitetura e custo](ARCHITECTURE.md) | Comparar os projetos existentes, escolher a tecnologia e estimar a utilização gratuita |
| [Ecrãs e percursos](UX.md) | Desenhar a experiência do filho e a do pai em telemóvel e computador |
| [Notificações](NOTIFICATIONS.md) | Implementar a comunicação e testar as limitações do iPhone X |
| [Modelo de dados](DATABASE.md) | Preservar os tempos, avaliações, correções e saldos |
| [33 critérios de aceitação](ACCEPTANCE_CRITERIA.md) | Rever o comportamento com testes e ensaios físicos |
| [Instruções para o agente](CLAUDE.md) | Preparar o trabalho e a entrega para revisão |
| [Instalação e recuperação](SETUP.md) | Correr localmente, configurar sem segredos, testar, publicar e recuperar |
| [Verificação](VERIFICATION.md) | Mapa A01–C11 para testes e evidências, resultados e matriz física pendente |
| [Decisões de implementação](DECISIONS.md) | Escolhas feitas, desvios e o que falta decidir pelo proprietário |

## Decisões de implementação propostas

A base técnica mais próxima é a XkyMeet. Aproveitar também a experiência de instalação e Web Push da XkyNext. Usar Svelte, TypeScript, Vite e um Cloudflare Worker com um Durable Object SQLite por família. Projetar para custo mensal adicional zero dentro das quotas gratuitas. A primeira prova deve verificar alertas reais, sobretudo com os iPhones bloqueados. O som de despertador personalizado em segundo plano e o ecrã sempre ligado no iPhone X não são garantidos.

Os detalhes abaixo são sugestões de desenho que o proprietário pode rever durante o piloto.

- Autenticar o pai com uma conta Google autorizada, emparelhar a instalação infantil com QR temporário e usar um código alternativo se necessário.
- Quando houver incerteza de rede, mostrar a hora estimada do toque ao pai para confirmação.
- Em caso de conflito de agenda, manter a tarefa atual e pedir ao pai que resolva a seguinte. Usar inicialmente agendamentos pontuais, com rotinas reutilizáveis.
- Corrigir e apagar através de acertos visíveis no extrato. Preservar períodos fechados. Começar com acumulação permanente e permitir escolher a base dos reinícios.
- Afinar com a família os intervalos dos avisos, a melodia, a apresentação de progresso e a política dos dias sem tarefas.
