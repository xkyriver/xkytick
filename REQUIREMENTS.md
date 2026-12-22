# Requisitos da versão familiar

Objetivo da primeira utilização. Uma criança de 8 anos consegue perceber o que deve fazer, quanto tempo tem e como indicar que acabou. O pai pode verificar o resultado presencialmente e decidir os pontos sem ter de acompanhar o relógio no próprio telefone.

## R01 · Acesso e alcance

PWA obrigatória em iPhone X, iPhone 16e e Android, com gestão pelo browser no computador. Um pai administrador e uma criança no piloto. A estrutura deve permitir outras crianças com saldos e tarefas independentes. Associação por QR temporário, sem email ou palavra-passe para a criança. Interface e notificações em português europeu e inglês dos EUA. Utilização privada primeiro, futura distribuição do código. Sem castigos ou automatismos associados ao saldo negativo.

## R02 · Preparação

- Criar tarefa avulsa ou reutilizar modelo com nome, duração e **um único valor V**. Mostram-se +V e −V. Alterar o envio sem alterar o modelo, salvo escolha explícita.
- Tarefas e rotinas prontas a usar para uma família nova, todas editáveis.

| Ordem | Nome | Duração | Valor | Aprovação | Reprovação base |
| ---: | --- | ---: | ---: | ---: | ---: |
| 1 | Pequeno-almoço | 10 min | 2 | +2 | −2 |
| 2 | Lavar os dentes | 3 min | 1 | +1 | −1 |
| 3 | Vestir | 5 min | 2 | +2 | −2 |
| 4 | Preparar a mochila | 5 min | 1 | +1 | −1 |

Atribuir agora ou agendar para data e hora. Aceitar modelos independentes, por exemplo «Tomar banho». Copiar os parâmetros de cada etapa para a ocorrência. A única atividade da criança é a que está em curso, em pausa ou à espera de avaliação. A fila futura pode ter várias tarefas.

## R03 · Ciclo de vida

| Origem | Ação | Resultado |
| --- | --- | --- |
| Preparada ou agendada | Pai inicia ou chega a hora | Em curso imediatamente, sem esperar por confirmação do filho |
| Em curso | Pai pausa | Em pausa, relógio e avisos temporais suspensos |
| Em pausa | Pai retoma | Em curso a partir do tempo guardado |
| Em curso | Filho toca em «Já terminei!» | Tempo congelado, proposta calculada, pai avisado, aguarda avaliação |
| Aguarda avaliação | Pai devolve para continuar | Retoma exatamente o tempo indicado. Não contar a espera pelo pai |
| Em curso ou em pausa | Pai acrescenta ou reduz tempo | Mantém tempo gasto, muda a duração e recalcula a previsão |
| Em curso, em pausa ou aguarda avaliação | Pai reinicia | Nova tentativa a zero com a duração atual. Invalidar a declaração e alertas da anterior |
| Em curso, em pausa ou aguarda avaliação | Pai cancela | Cancelada sem ganho nem perda |
| Em curso, em pausa ou aguarda avaliação | Pai avalia | Tempo definitivo, nota opcional, decisão e saldo registados |
| Avaliada | Pai edita ou apaga | Ajuste da diferença ou anulação. Não reiniciar a tarefa nem avançar a rotina novamente |

É possível aprovar antes do fim. A criança pode declarar conclusão antes, no instante ou depois do prazo. Só o pai altera a tarefa e decide o resultado. Sem toque nem intervenção do pai, o temporizador continua a mostrar atraso. O fim do tempo, por si só, não fecha a tarefa. Uma declaração pendente não expira. O tempo que o pai demora a avaliar nunca agrava a proposta.

## R04 · Tempo e pontuação

Usar duração atual D estritamente positiva e tempo ativo T, ambos com a mesma precisão. Somar apenas os segmentos em execução da tentativa atual. Restante = máximo de D − T e zero. Atraso = máximo de T − D e zero. O valor por tarefa é inteiro positivo. As comparações usam instantes, sem arredondar os segundos apresentados.

**Regra confirmada.** O pai define a duração D e o valor V de cada tarefa. Se T ≤ D, a proposta é +V, independentemente do tempo que sobrar. Se T > D, descontar V por cada múltiplo da duração que tenha sido **ultrapassado**. No instante exato de cada limite mantém-se a proposta anterior.

Para T > D, calcular `−V × ceil((T − D) / D)`, arredondando o número de períodos de atraso para cima. Usar o tempo ativo fixado ao parar. Não fazer lançamentos periódicos.

| Tempo ativo para D = 10 min e V = 2 | Atraso | Proposta | Saldo antes da decisão, se começou em 5 |
| --- | --- | ---: | ---: |
| 09:59 | Nenhum | +2 | 5 |
| 10:00 exatos | Nenhum | +2 | 5 |
| 10:01 | 00:01 | −2 | 5 |
| 12:00 | 02:00 | −2 | 5 |
| 19:59 | 09:59 | −2 | 5 |
| 20:00 exatos | 10:00 | −2 | 5 |
| 20:01 | 10:01 | −4 | 5 |
| 29:59 | 19:59 | −4 | 5 |
| 30:00 exatos | 20:00 | −4 | 5 |
| 30:01 | 20:01 | −6 | 5 |

Exemplo de declaração. Se o filho parar aos 12 minutos e o pai só avaliar aos 30, a proposta continua em −2. Se o pai a confirmar, o saldo passa de 5 para 3. Se a devolver para continuar, recomeça nos 12 minutos ativos.

A proposta é visível e não altera o extrato. O pai vê a decomposição, confirma a proposta ou escolhe explicitamente outra decisão. Aprovar concede +V. Reprovar desconta o valor base e os extras de atraso aplicáveis. A opção neutra vale sempre zero. O pai pode juntar uma nota visível ao filho e corrigir posteriormente o resultado. Distinguir no histórico o cumprimento do prazo e a decisão do pai.

Proposta para alterações. A duração revista é usada tanto para o prazo como para os blocos de atraso. Reduzir abaixo do tempo já decorrido mostra a proposta de atraso antes de confirmar. Prolongar pode repor tempo restante. Não deixar editar uma duração para zero ou transformar uma tarefa avaliada em ativa.

## R05 · Rotinas e conflitos

O pai pode começar uma rotina manualmente ou agendar o seu início. Só a primeira etapa tem hora fixa. Nas seguintes, **«Avaliar e iniciar a próxima»** regista a decisão atual e começa a próxima de uma vez. «Só avaliar» deixa a próxima pronta para início manual. Na última etapa mostrar «Avaliar e terminar rotina». Declarar conclusão, deixar expirar, cancelar ou corrigir nunca inicia automaticamente outra etapa.

Proposta para colisões. Se uma tarefa agendada encontrar uma em curso, pausada ou pendente, manter a atual. Avisar o pai e deixar a nova por iniciar, sem retirar tempo à criança. Permitir iniciar depois, reagendar ou cancelar. Se dois inícios forem simultâneos, o servidor aceita um e torna o conflito explícito. Para um início agendado livre, respeitar a hora programada mesmo que o aviso chegue tarde. Se o servidor recuperar já depois de toda a janela prevista, propor ao pai novo início em vez de criar retroativamente uma penalização.

## R06 · Ligação, alertas e tempo incerto

Aplicar a [matriz de notificações](NOTIFICATIONS.md) com arranque imediato. O pai vê se a app recebeu o evento e se a tarefa foi aberta. Com ecrã bloqueado ou aplicação suspensa, o servidor mantém o prazo.

Proposta para falhas de rede. O pai só recebe confirmação de início ou avaliação após aceitação do servidor. Não executar mais tarde em silêncio um início manual que falhou. No toque do filho guardar de imediato o tempo estimado a partir da última sincronização, a tentativa e o identificador único da declaração. Enviar assim que possível, incluindo ao reabrir. Se não existir confirmação, assinalar a incerteza e mostrar ao pai a hora estimada e a de receção. O pai fixa o tempo a considerar antes de decidir. Nunca converter atraso de rede em débito automático. Se a tentativa já tiver mudado, explicar o conflito e não aplicar a declaração à nova tentativa.

## R07 · Saldo e histórico partilhado

O pai define o saldo inicial, atribui ou retira pontos manualmente e pode editar e apagar registos. Os pontos compensam-se integralmente. Um saldo de −3 com um crédito de +5 passa a +2. Ambos consultam o extrato com tarefa, resultado, instante, movimento, saldo naquele momento e observação. O saldo pode ficar negativo sem criar outros objetos ou ações.

Disponibilizar nas definições acumulação permanente, reinício manual, diário, semanal e mensal. Propor permanente por omissão, semana à segunda-feira, início de dia à meia-noite e primeiro dia do mês na zona da família, inicialmente Europe/Lisbon. [Exemplos e decisões de fecho de período](DATABASE.md). Não apagar o passado num reinício.

Troca de pontos por tempo (pedido do proprietário, 22/12/2026). A criança pode trocar pontos do seu saldo por tempo. O pai define se a troca está disponível, quantos minutos vale cada ponto e em que dias pode ser feita. Por omissão está disponível, com 5 minutos por ponto, ao sábado e ao domingo.

## R08 · Estatísticas da primeira versão

Proposta de cálculo para os dois perfis. Aplicar a versão válida de cada tarefa uma vez, pela data local da conclusão. Usar o tempo final que o pai confirmou. Registos apagados, tentativas reiniciadas, cancelamentos, tarefas pendentes e ajustes de pontos não entram no desempenho. As decisões neutras aparecem em separado.

| Indicador do pai | Cálculo |
| --- | --- |
| Aprovação | Aprovadas a dividir pela soma de aprovadas e reprovadas |
| Pontualidade e evolução | Proporção com T ≤ D entre resultados não neutros com tempo confirmado, por dia e semana |
| Tempo médio por tarefa | Média do tempo ativo confirmado por modelo em resultados não neutros, com número de observações |
| Dificuldades | Mostrar frequência de atrasos e atraso médio entre atrasos por tarefa, sempre com dimensão da amostra |
| Saldo | Último saldo do dia, incluindo ajustes e reinícios. Distinguir dias sem movimento |
| Dias consecutivos | Dias de calendário com pelo menos uma avaliação não neutra, todas aprovadas e sem pendências. Proposta de interromper a sequência num dia vazio |

Sem denominador mostrar «Sem dados». O filho consulta o extrato e um [gráfico simples de progresso](UX.md), sem rankings. Verificar que aprovar uma tarefa atrasada conta como aprovação e continua a ser atraso para a pontualidade.
