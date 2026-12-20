# Alertas, entrega e sincronização

## Contrato de produto

| Evento | Pai | Filho |
| --- | --- | --- |
| Início manual, agendado ou em rotina | Estado no painel | Aviso de início |
| Sem confirmação técnica dentro do intervalo previsto | Aviso de falha possível | — |
| A tarefa fica visível | Atualiza «Aberta às …» | — |
| Metade do tempo | — | — |
| Faltam 2 minutos | — | Aviso configurável |
| Faltam 30 segundos | — | Aviso configurável |
| Prazo atingido com a tarefa ainda a decorrer | Verificar tarefa | Tempo esgotado |
| «Já terminei!» | Avaliar agora | Ecrã de espera |
| Aprovação ou reprovação | Resultado no painel | Resultado e acesso à observação |
| Alteração do tempo | Novo prazo no painel | Duração atualizada |
| Cancelamento | Estado no painel | Tarefa cancelada |

Propostas complementares a validar no piloto. Mostrar pausa, retoma, reinício, decisão neutra e correções nos ecrãs ligados. Notificar também o filho se o reinício exigir nova ação. Não tocar a cada ponto de atraso. Um conflito de agenda é dirigido apenas ao pai.

Os avisos intermédios podem ser desligados ou ajustados pelo pai. Usar apenas os limiares estritamente inferiores à duração e ainda futuros. Uma tarefa de 2 min só recebe o aviso de 30 s. Uma de 30 s recebe início e fim. Recalcular ao editar, sem reproduzir avisos já emitidos na mesma tentativa nem disparar uma série de avisos ultrapassados. Um aviso conta como emitido para um aparelho quando o serviço push o aceitou. Um envio recusado volta a ser tentado no limiar do novo prazo, se o pai alterar a duração, sem repetir nos aparelhos que já o receberam. Um aviso desligado pelo pai não sai em nenhuma repetição. (Decisão do proprietário de 19/12/2026, proposta na terceira revisão.) Se o pai encurtar a tarefa para menos do que o tempo já usado, o prazo fica ultrapassado: o pai recebe uma vez o aviso para verificar a tarefa e o filho um único aviso de tempo esgotado, sem aviso separado de alteração da duração. A tarefa continua aberta e nenhum ponto é descontado. (Decisão do proprietário de 19/12/2026, proposta na quarta revisão.)

## O que o pai pode verificar

| Indicador | Evidência necessária |
| --- | --- |
| Iniciada | Estado gravado no servidor com hora de início |
| Enviada ao serviço push | Pedido aceite pelo fornecedor. Não demonstra receção no telefone |
| Recebida pela app | Confirmação autenticada da instalação do filho pelo service worker ou pelo cliente ligado ao receber o evento |
| Aberta | Ecrã da tarefa correta renderizado e visível no dispositivo do filho, com confirmação ao servidor |
| Sem confirmação | Não chegou confirmação técnica. Pode ter falhado a rede de retorno |

O estado «Aberta» não prova que a criança leu o texto. Registar o primeiro instante por tentativa, sem regredir com confirmações fora de ordem. A abertura implica receção. A tarefa começa logo, mesmo sem subscrição ou ligação do filho. Se a entrega for impossível, avisar imediatamente o pai. Caso contrário, propor aviso único após o menor de 30 s e metade da duração, enquanto a tarefa ainda estiver ativa e sem confirmação. Mostrar «Recebida, ainda não aberta» separadamente. Ao restabelecer a ligação mostrar o estado real, incluindo eventual atraso.

## Som e compatibilidade

- **iPhone X e 16e**. Confirmar no aparelho a versão do iOS. O [Web Push no iPhone](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) exige iOS 16.4 ou posterior, instalação no ecrã principal e autorização após gesto do utilizador. A [Apple inclui o iPhone X na linha iOS 16](https://support.apple.com/en-us/100100). Instalar antes do emparelhamento. Oferecer «Ativar avisos» e «Testar neste aparelho» nos dois perfis.
- **Aplicação visível**. Após um toque explícito para ativar e testar o áudio, tentar uma melodia infantil curta e repetível até «Ouvi», «Já terminei!» ou mudança de estado. Propor um limite de 30 s por segurança e botão de silêncio sempre visível. Reservar a repetição para início e fim. Mostrar sempre um aviso visual. O [WebKit restringe reprodução automática](https://webkit.org/blog/6784/new-video-policies-for-ios/). Uma sessão anterior não garante som depois de suspender ou reabrir.
- **Bloqueada ou em segundo plano**. Usar o aviso normal do sistema. A [norma de notificações](https://www.w3.org/TR/notifications/) deixa o som à plataforma. Volume, silêncio, Concentração, permissões e rede influenciam o resultado. Não prometer melodia personalizada, repetição ou pontualidade absoluta. Sem áudio silencioso para manter a app acordada, nem tempestade de pushes.
- **Ecrã ligado**. Pedir Screen Wake Lock apenas em primeiro plano durante a execução, libertar ao sair, pausar ou terminar e tentar novamente ao regressar. A [correção para apps instaladas chegou no Safari 18.4](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes). No iPhone X assumir que o ecrã pode bloquear, mesmo que a API exista. Mostrar a limitação e recuperar o tempo correto ao reabrir.
- **Android e computador**. Testar instalação e permissões em Chrome Android. No computador, aceitar gestão completa num separador sem obrigar à instalação ou à ativação de push. O pai escolhe que aparelhos recebem alertas.

## Entrega durável

1. Manter uma fila SQLite ordenada por instante UTC, com uma chave única por tarefa, tentativa, tipo, limiar e geração do prazo. Incluir inícios, ausência de confirmação, lembretes, prazo, reinicializações e novas tentativas de transporte. Sem eventos por segundo ou por ponto de atraso.
2. Há [um único alarme por Durable Object](https://developers.cloudflare.com/durable-objects/api/alarms/). Programar o vencimento mais próximo, incluindo após cada alteração. Garantir que uma falha entre a escrita e o agendamento não deixa trabalho sem alarme, com recuperação ao arrancar e em cada pedido. O alarme pode ser repetido. Processar todos os itens vencidos por ordem, em lotes limitados, rearmar e descartar gerações inválidas.
3. Verificar de novo o estado ao despachar. Uma pausa, conclusão, cancelamento ou alteração torna obsoletos os envios incompatíveis. A passagem do prazo apenas atualiza o estado e os avisos. Nunca lança pontos. Se o alarme acordar tarde, usar os instantes originais e omitir lembretes já inúteis.
4. Usar uma biblioteca Web Push mantida e compatível com o runtime, chaves VAPID próprias e privadas só no servidor. Validar destinos de subscrição, recusar redirecionamentos inesperados e limitar tentativas. Remover subscrições expiradas (404/410), repetir falhas transitórias com espera crescente até expirar a utilidade. Aplicar [TTL por mensagem](https://www.rfc-editor.org/rfc/rfc8030.html#section-5.2), curto nos lembretes.
5. Cada push recebido pelo service worker tem de produzir uma [notificação visível](https://webkit.org/blog/12945/meet-web-push/). Mostrar primeiro, tentar confirmar receção em paralelo sem depender da abertura. Usar identificador estável para agrupar repetições. Evitar duplicar áudio da interface e do sistema quando possível. Não garantir entrega única pela rede. Uma mensagem já expedida pode chegar tarde. Ao tocar, abrir apenas uma rota interna, verificar a sessão e carregar o estado atual.
6. No ecrã bloqueado preferir «Tens uma tarefa nova» ou «Há uma tarefa para avaliar». Dentro da aplicação mostrar os detalhes. Gerar mensagens na língua do destinatário. Guardar diagnóstico mínimo por evento e aparelho, sem conteúdos pessoais.
