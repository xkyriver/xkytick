# Critérios de aceitação e guião de revisão

Cada cenário é um teste a executar pelo agente de desenvolvimento ou pelo revisor. Nenhum resultado é presumido. Guardar a revisão do código, ambiente, dados fictícios, procedimento, resultado observado e evidência. Identificar as propostas de produto ainda sujeitas a afinação no piloto.

## Domínio e calendário

| ID | Ação ou condição | Resultado esperado |
| --- | --- | --- |
| A01 | Criar modelo de 10 min e 2 pontos. Atribuir cópia com 8 min e 3 pontos | Cópia mostra +3 e −3. Modelo continua com 10 min e ±2. Não há dois valores editáveis |
| A02 | D = 600 000 ms e V = 2. Parar em 599 999, 600 000 e 600 001 ms | Propostas +2, +2 e −2. Verificar também todos os exemplos de [R04](REQUIREMENTS.md) |
| A03 | Com D = 10 min e V = 2, parar 1 ms antes, no instante exato e 1 ms depois dos limites de 20 e 30 min | Aos 20 min, a sequência é −2, −2, −4. Aos 30 min, é −4, −4, −6. Com D = 5 min e V = 3, aos 15 min exatos dá −6 e 1 ms depois dá −9 |
| A04 | Deixar passar os 30 min sem toque ou decisão, com D = 10 min e V = 2 | Ambos veem o atraso. A previsão é −4 aos 30 min exatos e −6 logo depois. Saldo inicial inalterado. Não há lançamento por intervalo |
| A05 | Tocar aos 12 min e aguardar 18 min pela avaliação | Tempo fixo em 12 min, proposta −2, sem avisos posteriores. Confirmar uma vez muda 5 para 3 |
| A06 | Tocar aos 4 min, esperar 5 min, pai devolve, executar mais 3 min | T = 7 min. Faltam 3 min. Nova declaração permitida e pai novamente avisado |
| A07 | Pausar aos 4 min durante 10 min. Retomar, acrescentar 2 min e reduzir 1 min | T continua 4 min no instante de retoma, D final 11 min. Restam 7 min. Nenhum aviso no prazo antigo |
| A08 | Reduzir duração de 10 para 4 min com T = 8 min e V = 2. Depois prolongar para 12 min | Mostrar impacto antes de confirmar. Propostas −2 e depois +2. Sem lançamento |
| A09 | Reiniciar e receber posteriormente declaração da tentativa anterior | Tempo da nova tentativa começa em zero. Declaração antiga não altera a nova. Cancelar mantém saldo e não inicia outra etapa |
| A10 | Aprovar antes do fim, reprovar uma declaração dentro do prazo, neutralizar um atraso e aprovar uma exceção tardia, em tarefas separadas | Movimentos +V, −V, 0 e +V. Notas e saldo visíveis em ambos os perfis |
| A11 | Duas ordens de início para a mesma criança. Repetir com perfis de crianças distintos em dados de teste | Só uma tarefa aberta por criança. O outro perfil não interfere nem consulta dados alheios |
| A12 | Agendar tarefa quando outra está pausada ou aguarda avaliação | A atual mantém-se, o pai vê o conflito e a segunda não começa a acumular atraso |
| A13 | Agendar rotina livre com ambos os clientes fechados. Declarar a primeira e avaliar sem avançar | Primeira inicia no servidor. Próxima fica pronta, sem arranque automático. Permitir início manual |
| A14 | Numa rotina de três etapas repetir o comando «Avaliar e iniciar a próxima» por falha de ligação | Uma avaliação e um único início. Última etapa encerra a rotina. Corrigir uma anterior não relança a seguinte |
| A15 | Agendar na transição de hora legal de Lisboa | Hora inexistente pede outra escolha. Hora ambígua mostra o fuso a confirmar. Uma ocorrência gera um único início |

## Saldo e dados

| ID | Ensaio | Resultado esperado |
| --- | --- | --- |
| B01 | Abertura escolhida, débito manual que leva a −3, crédito de +5 | Ambos veem +2 e o saldo depois de cada movimento. Nenhuma consequência automática |
| B02 | Reproduzir o exemplo completo do [extrato](DATABASE.md). Repetir a anulação e depois corrigir só uma nota de outro registo | Saldos 5, 7, 6, 2, 4. Sem novo efeito por repetição ou nota. Estatísticas excluem registo anulado |
| B03 | Pai avalia simultaneamente no computador e telefone. Simular falha após a gravação, antes da resposta | Só uma decisão em vigor, sem lançamento repetido. Conflito exige revisão explícita |
| B04 | Testar permanente, manual, diário, semanal e mensal. Fechar os clientes, cruzar fronteiras e repetir o alarme | Base aplicada uma vez por fronteira devida, inclusive na mudança da hora. Permanente conserva saldo. Histórico preservado |
| B05 | Conclusão antes da meia-noite, avaliação no dia seguinte e correção de outro período já fechado | Estatística no dia de conclusão, pontos no dia de avaliação. Acerto antigo não altera a base atual, segundo política proposta |
| B06 | Três tarefas de 10 min terminadas aos 6, 9 e 12 min, aprovadas a primeira e terceira. Acrescentar uma neutra, uma apagada e um ajuste | Aprovação 2/3, pontualidade 2/3 com membros diferentes, média 9 min. Sem dados num dia vazio. Gráfico do filho condiz com os tempos |
| B07 | Restaurar cópia fictícia numa instalação isolada, reconstituir saldo por sequência e reiniciar objeto | Saldos e estados coincidem, evento futuro recuperado, nenhum envio ou sessão real reativado |

## Comunicação, interface e privacidade

| ID | Ensaio | Resultado esperado |
| --- | --- | --- |
| C01 | Testar cada linha da [matriz de alertas](NOTIFICATIONS.md) com pai em pt-PT e filho em en-US e depois inverter | Destinos e idioma corretos. Não avisa a meio. Tarefas de 2 min e 30 s respeitam os limiares. Desativar um aviso funciona |
| C02 | Fornecedor aceita envio, mas telefone do filho não confirma. Depois recebe sem abrir e finalmente abre | Pai avisado uma vez no intervalo previsto. Distinguir envio, receção e abertura. Tempo original respeitado |
| C03 | Filho toca sem rede, reabre e recupera ligação. Repetir com cancelamento e reinício pelo pai | Hora local preservada como estimativa, decisão exige confirmação, sem débito automático ou alteração de outra tentativa |
| C04 | Mudar relógio local, suspender PWA, interromper WebSocket e recuperar após várias versões | Prazo e saldo inalterados. Ao regressar os ecrãs convergem para o estado do servidor |
| C05 | Repetir alarme, simular envio transitório, subscrição expirada e lembrete já obsoleto | Nenhuma segunda transição. Repetição limitada, remoção da subscrição inválida e nenhuma nova expedição obsoleta. Um push antigo abre o estado atual |
| C06 | Fazer coincidir um aviso e um reinício de saldo. Interromper e reativar o objeto | As duas ações devidas são processadas uma vez em termos de negócio. O próximo evento permanece agendado |
| C07 | Usar QR expirado, já consumido, código errado, dispositivo revogado e conta Google não autorizada | Acesso recusado. Após revogação cessam leituras, alterações, eventos e novos envios para essa instalação |
| C08 | Perfil infantil tenta editar, avaliar, ver outro perfil ou reutilizar sessão após sair | Servidor recusa cada operação. Interface, cache, logs e notificações não revelam dados indevidos |
| C09 | Testar a 51%, 50%, 20%, 19%, prazo e atraso, com letra grande, movimento reduzido e som desligado | Cores e texto corretos, valores legíveis, ação principal alcançável e nenhum anúncio por segundo |
| C10 | Abrir painel e histórico num computador sem push, gerir a partir dele e repetir com rede indisponível | Gestão completa enquanto ligado. Sem falso sucesso offline. O telefone continua a receber alertas se autorizado |
| C11 | Medir uma rotina, rever quotas e falhar deliberadamente o transporte num teste isolado | Sem tráfego por segundo, diagnóstico recuperável, sem alteração indevida do tempo ou saldo |

## Matriz física a preencher

Registar em cada célula o resultado observado ou «não aplicável» com motivo. Testar com o aparelho efetivamente bloqueado e anotar a versão de sistema, o modo de silêncio, a hora do envio e o som ouvido. Um simulador de browser não comprova receção em segundo plano.

| Dispositivo | Instalação e acesso | Som em primeiro plano | Push fechado e bloqueado | Sem rede e regresso | Ecrã ligado e retoma |
| --- | --- | --- | --- | --- | --- |
| iPhone X do filho | Pendente | Pendente | Pendente | Pendente | Pendente |
| iPhone 16e do pai | Pendente | Pendente | Pendente | Pendente | Pendente |
| Android com Chrome | Pendente | Pendente | Pendente | Pendente | Pendente |
| Computador no browser | Pendente | Pendente | Opcional | Pendente | Pendente |

Repetir com permissões recusadas e Concentração ativa. Confirmar que os controlos continuam acessíveis e a limitação é indicada. Identificar como bloqueadores de utilização real qualquer exposição de dados, saldo incorreto, perda de declaração, início duplicado ou falha sistemática de alertas nos telefones configurados. Distinguir estes casos de restrições documentadas do sistema operativo.
