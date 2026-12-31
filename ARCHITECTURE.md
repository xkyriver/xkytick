# Alojamento e arquitetura propostos

## Decisão para a versão familiar

Usar uma PWA Svelte 5, TypeScript e Vite, com uma única origem HTTPS. Um Cloudflare Worker serve os ficheiros estáticos, valida a sessão e encaminha os pedidos. Um Durable Object com SQLite por família conserva o estado, ordena os comandos e prepara os alertas. O serviço de push do sistema operativo entrega as notificações. Uma ligação WebSocket atualiza os ecrãs abertos.

Isto permite fechar as duas aplicações sem perder o próximo início agendado, o aviso de fim ou o saldo. Um alojamento só de ficheiros deixaria estas tarefas dependentes de um browser em execução. Não é preciso manter um computador em casa ligado, alugar uma VPS ou contratar uma base de dados à parte.

## O que aproveitar dos projetos existentes

Comparação dos ficheiros disponíveis no GitHub na preparação do plano. As referências descrevem o código e a documentação dos projetos. A configuração efetiva das contas e a utilização das quotas não foram inspecionadas.

| Projeto | O que aproveitar | Diferença relevante |
| --- | --- | --- |
| [XkyMeet](https://github.com/xkyriver/xkymeet/blob/main/docs/DECISIONS.md) · [configuração](https://github.com/xkyriver/xkymeet/blob/main/wrangler.jsonc) · [dependências](https://github.com/xkyriver/xkymeet/blob/main/package.json) | É o modelo de alojamento mais próximo. PWA, Svelte, Worker, autenticação Google, domínio testável, SQLite por entidade, versões e alarmes | A unidade aqui é a família. O temporizador pede atualização imediata entre ecrãs. Dispensar diretório de reuniões, Drive, email e modo de demonstração em produção |
| [XkyNext](https://github.com/xkyriver/xkynext/blob/main/README.md) · [cliente push](https://github.com/xkyriver/xkynext/blob/main/next/app/push.ts) · [service worker](https://github.com/xkyriver/xkynext/blob/main/next/app/public/push-sw.js) | Instalação no iPhone, deteção de suporte, subscrição por dispositivo e idioma, teste de entrega e testes Playwright | Adaptar o transporte ao runtime do Worker. O envio atual usa funções Supabase. Aqui cada prazo é individual e pode mudar em segundos. Evitar sincronizar avaliações por ordem de chegada de alterações offline |
| [XkyMD](https://github.com/xkyriver/xkymd/blob/main/README.md) e [XkySpan](https://github.com/xkyriver/xkyspan/blob/main/README.md) | Publicação simples e interface no browser | O alojamento estático por si só não coordena os dois dispositivos |

Usar projetos, origens, segredos, dados e subscrições separados. Reutilizar padrões, verificar licenças antes de transportar código. Sem dependência privada para compilar a futura distribuição aberta. Não alterar os restantes projetos.

## Custo incremental previsto

**Objetivo de 0 €/mês** para uma família no plano Free, com o endereço HTTPS incluído ou um subdomínio já disponível. Evitar ativar serviços pagos. O custo de registar um domínio novo fica fora desta estimativa.

| Recurso | Referência do plano gratuito | Impacto no desenho |
| --- | --- | --- |
| [Workers](https://developers.cloudflare.com/workers/platform/pricing/) | 100 000 pedidos dinâmicos/dia, 10 ms de CPU por invocação. Ficheiros estáticos gratuitos | Servir a interface diretamente. Medir a autenticação e os envios no ambiente de teste |
| [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) | 100 000 pedidos/dia e 13 000 GB-s/dia | [WebSockets com hibernação](https://developers.cloudflare.com/durable-objects/best-practices/websockets/), sem atividade periódica por segundo |
| SQLite nos objetos | 5 milhões de linhas lidas/dia, 100 000 escritas/dia e 5 GB no total | Indexar vencimentos e histórico, paginar o extrato, limitar registos técnicos |

Exemplo de dimensionamento, por validar com métricas. Com 20 tarefas/dia, mesmo reservando 50 pedidos dinâmicos, 50 invocações do objeto e 100 escritas por tarefa, seriam 1 000 pedidos, 1 000 invocações e 2 000 escritas diárias, além de sessões, consultas e períodos sem tarefas. Medir também índices, tentativas, duração e outras aplicações da conta. Um pedido por segundo por dispositivo durante 16 horas daria 115 200 pedidos por dia só para dois ecrãs. Por isso, os segundos passam localmente.

Antes de publicar, verificar o plano ativo, consumo agregado e limites em vigor. Ao esgotar uma quota gratuita podem ocorrer erros. Mostrar indisponibilidade, conservar operações por confirmar e recuperar o estado antes de retomar. Se a conta já for paga, confirmar custos marginais antes de a usar. Distribuir o código para instalação por outras famílias não implica financiar uma instância pública.

## Fluxo de uma tarefa

1. O pai inicia uma tarefa. A API recebe o identificador do comando, a versão esperada e os valores escolhidos. A família e as permissões são derivadas da sessão validada.
2. O objeto verifica o acesso e conflitos, aplica a operação numa transação com os eventos a enviar e devolve a versão, a hora do servidor e o estado autorizado. Ver [modelo de dados](DATABASE.md).
3. Os ecrãs ligados recebem a nova versão. O serviço de notificações despacha a mensagem através de Web Push. A abertura do ecrã da tarefa tem confirmação própria.
4. Cada cliente estima o tempo com a amostra do servidor, o tempo de ida e volta e um relógio monotónico local. Voltar ao primeiro plano, recuperar ligação ou detetar um salto força nova leitura. Uma mudança no relógio do telefone nunca altera o saldo.
5. O toque em «Já terminei!» congela a apresentação de imediato. O servidor guarda a declaração e avisa o pai. Só uma avaliação autorizada lança o movimento definitivo.
6. O servidor transmite a alteração a todos os dispositivos autorizados. Se houver uma lacuna de versões, o cliente volta a pedir o estado atual. A aplicação funciona também por HTTP com atualização ao recuperar o foco e consultas espaçadas enquanto visível se a ligação persistente falhar.

## Limites entre componentes

- **Domínio TypeScript puro** com relógio injetado. Transições, propostas de pontuação, apuramento do tempo, rotinas, calendários e estatísticas testáveis sem rede. A pré-visualização do cliente usa as mesmas regras do servidor.
- **Camada HTTP** com leitura do estado, biblioteca, agenda, histórico paginado e métricas. Comandos autenticados para alterações. Responder com erro de validação, acesso recusado ou conflito de versão e estado recuperável. O cliente nunca fornece um saldo final.
- **Objeto da família** com [armazenamento transacional](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/), migrações versionadas e escritas agrupadas sem chamadas de rede dentro da transação. Após reinício recuperar tudo do armazenamento, incluindo a próxima ação.
- **Integrações** isoladas para identidade do pai, subscrições push, agenda e transporte em tempo real. Sem obrigar um contribuinte a ter uma conta real para executar testes locais. [Protocolo de alertas](NOTIFICATIONS.md).
- **PWA** com manifesto, ícones, modo autónomo, âmbito estável, interface localizável e cache apenas de recursos públicos versionados. Verificar [compatibilidade do build Vite](https://vite.dev/guide/build.html) incluindo dependências, CSS e service worker em iOS 16.4. Atualizar sem interromper uma declaração pendente.

## Identidade e privacidade

- Proposta para o pai, seguindo a XkyMeet, de [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect) com uma única identidade previamente autorizada. Validar o fluxo e o token com biblioteca mantida, incluindo emissor, audiência, validade, state e nonce. Associar pelo identificador estável do fornecedor. Sem criação pública de contas ou primeiro visitante automaticamente administrador. Testar regresso ao modo instalado após login.
- Para o filho, associar a instalação já aberta por QR temporário. Alternativa por código introduzido nessa mesma instalação, útil se a câmara abrir o Safari separado. Proposta de validade de 5 minutos, uso único, limite de tentativas, segredo aleatório guardado sob forma de resumo e confirmação pelo pai do aparelho apresentado. Não incluir credenciais permanentes no QR.
- Sessões revogáveis por dispositivo, cookies Secure, HttpOnly e SameSite adequados ao fluxo. Validar origem nos pedidos de escrita e WebSockets, proteger contra CSRF, validar permissões por comando e limitar cada consulta, evento e subscrição ao respetivo destinatário. Revogar também ligações abertas e pendentes de envio. Limpar dados locais ao sair ou trocar de perfil.
- A criança usa um dos guardiões da app, com nome e desenho próprios. Sem nome, alcunha, email, data de nascimento, publicidade, localização, gravações ou monitorização de outras aplicações. Evitar dados pessoais no ecrã bloqueado, telemetria, URLs, erros e exemplos. Nunca registar cookies, tokens, QR ou endpoints push completos. Não há texto livre: nomes de tarefas, rotinas e grupos, notas e motivos são escolhidos de listas, e o servidor recusa tudo o resto.
- Preparar recuperação do acesso do pai e exportação privada dos dados familiares com restauro ensaiado. Não exportar segredos, sessões ou subscrições. Antes da abertura do código, rever licenças, exemplos e segredos e separar o código distribuído dos dados da família.
