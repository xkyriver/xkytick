# Dados e integridade

Modelo lógico proposto para SQLite dentro do objeto de cada família. Os nomes são indicativos. Datas persistidas em UTC com precisão de milissegundos. Os calendários guardam também a zona IANA e a hora civil escolhidas. Pontos inteiros com sinal nos movimentos, uma única magnitude positiva na tarefa.

## Diretório

Desde a 0.8.0, um objeto separado (`src/server/directory.ts`) indica a família de cada conta Google e de cada código de emparelhamento aberto, ambos guardados só como resumo criptográfico. Não tem perfis, tarefas nem emails. As tentativas por ligação e os códigos gastos são apagados quando o prazo termina, por um alarme próprio. Os dados abaixo existem à parte em cada família.

## Sem texto livre

A partir da migração 4, as colunas `name`, `note`, `reason`, `label` e `nickname` guardam só identificadores das listas em `src/lib/catalogue.ts` e `src/lib/guardians.ts`, e `icon` e `avatar` ficam vazias. O servidor recusa o que não está nas listas e devolve os textos na língua de cada aparelho. A migração, também aplicada a cada cópia restaurada, converte os dados antigos sem mexer em saldos, tempos ou decisões: os nomes que não estão na lista passam a «Missão N», «Rotina N» ou «Grupo N», e as notas escritas desaparecem. **Não tem volta.** Um identificador publicado nunca muda de significado nem sai da lista.

## Entidades

| Registo | Campos e relações principais | Garantia |
| --- | --- | --- |
| Família e perfil | Identificador da família, identidade autorizada do pai, zona, crianças com um guardião da lista, único na família | Um administrador, dados segregados por criança |
| Dispositivo e sessão | Perfil, papel, instalação, validade, revogação, idioma, subscrição e estado técnico | Depois da troca de conta, só se enviam novos eventos do perfil atual |
| Convite | Criança, resumo do segredo, expiração, tentativas, consumo, confirmação do pai | Consumo atómico de um único uso |
| Modelo | Tarefa da lista, duração, valor, versão, arquivado | Alterar ou apagar o modelo não altera tarefas anteriores |
| Rotina e etapas | Origem (rotina da app ou da família), em uso ou não, ordem única por rotina, referência e cópia dos parâmetros, execução da rotina, posição | Cada etapa arranca no máximo uma vez por execução |
| Arrumação | Dentro das definições da família: revisão, entradas soltas por ordem e grupos com nome da lista e entradas por ordem | Só organiza o ecrã do pai. Uma revisão antiga é recusada. Entradas apagadas são ignoradas e as novas ficam soltas |
| Agenda | Destinatário, data local, zona, instante resolvido, tarefa ou rotina, estado | Uma ocorrência consumida não volta a iniciar |
| Tarefa atribuída | Criança, origem, tarefa da lista, duração inicial e atual, valor, estado, versão, tentativa | Uma única tarefa em curso, pausada ou pendente por criança, com índice único parcial |
| Tentativa e segmentos | Início e fim de cada período ativo, causa da paragem, revisão de prazo, declaração, hora de receção, confiança da hora | Nunca somar pausas. Só a tentativa atual pode ser declarada. Conservar anteriores como reiniciadas |
| Avaliação e revisões | Tarefa, tentativa, tempo fixado, parâmetros usados, versão da regra, proposta, decisão, nota, autor, instante, motivo de correção | Uma decisão em vigor. Revisões ligadas à original. Nota partilhada |
| Política e período | Modo de reinício, base, zona, início, fim e identificador do período | Abrir cada período uma única vez |
| Movimento | Criança, sequência, período, instante, tipo, origem, revisão, variação, saldo após, ligação ao lançamento corrigido | Sequência única por criança e unicidade da origem do movimento por revisão |
| Troca | Criança, pontos, minutos, instante, anulação | Um movimento por troca, nunca abaixo de zero. Anular devolve os pontos uma única vez |
| Comando | Identidade, chave de repetição, resumo do pedido, versão esperada, resultado | Uma repetição válida devolve a mesma resposta. Impedir reutilização da chave com outro conteúdo |
| Trabalho e entregas | Vencimento, tentativa, revisão do prazo, tipo, destinatário, estado, tentativas de envio, confirmação e abertura | Índice por vencimento, evento único por destino e versão. Sem duplicar a ação de negócio |

Indexar ainda o extrato por criança e sequência e os resultados por criança, modelo e data. Usar chaves estrangeiras, restrições de estado e intervalos válidos. O identificador do perfil enviado no pedido nunca concede acesso.

## Uma avaliação, um efeito

1. Validar sessão, papel e criança. Recuperar o resultado se o comando já tiver sido aceite. Uma repetição do mesmo pedido funciona mesmo depois de avançar a versão.
2. Verificar versão, tentativa e estado. Se o computador e o telemóvel decidirem em simultâneo, só a primeira decisão produz efeito. Uma segunda intenção exige a operação explícita de correção.
3. Na mesma transação, resolver o período de saldo, fixar o tempo, registar a decisão e o movimento, atualizar a tarefa, invalidar os avisos antigos e preparar os novos. Se o pai escolheu avançar na rotina, iniciar exatamente a etapa seguinte nessa transação.
4. Guardar o resultado do comando e a nova versão. Só depois de confirmar a escrita publicar as mudanças. Falhar o envio de uma notificação não pode desfazer a decisão ou duplicar o lançamento.

## Extrato verificável

O saldo é a soma dos movimentos desde a abertura, incluindo os ajustes de reinício. O saldo guardado em cada linha deve coincidir com a soma até essa sequência. Ordenar por sequência do servidor, mesmo que dois eventos tenham a mesma hora. Uma classificação neutra gera uma linha de valor zero. Cancelamentos aparecem no histórico de tarefas sem lançamento.

Exemplo com valor de tarefa 2 e correções no mesmo período.

| Operação | Variação | Saldo registado |
| --- | ---: | ---: |
| Abertura escolhida pelo pai | +5 | 5 |
| Pequeno-almoço aprovado | +2 | 7 |
| Ajuste manual | −1 | 6 |
| Correção para reprovação, de +2 para −2 | −4 | 2 |
| Apagar essa avaliação, de −2 para 0 | +2 | 4 |

Ao editar, aplicar a diferença entre o novo efeito e o efeito líquido anterior. Uma alteração só da nota não lança pontos. Ao apagar, retirar a tarefa das vistas normais e das estatísticas e anular o efeito líquido ainda em vigor uma única vez. Apagar uma criança é diferente: elimina todas as linhas dela em todas as tabelas, sem deixar histórico (`eraseChild`). No extrato dos dois perfis identificar a anulação e os lançamentos anulados, preservando o saldo que existia em cada momento. A mesma regra aplica-se a ajustes manuais. Não confundir esta anulação com eliminação definitiva de dados pessoais.

## Reinicializações

Proposta operacional. O valor inicial é escolhido pelo pai. A base dos reinícios seguintes é configurável, inicialmente zero. Registar o reinício como diferença entre a base e o saldo anterior. Aritmética de exemplo para repor −3 a zero exige um movimento de +3. A primeira avaliação depois da meia-noite pertence ao período em que o pai confirmou a decisão. A pontualidade usa o instante da conclusão.

Para corrigir um período já encerrado, preservar a base do período atual. Mostrar no histórico do período antigo o acerto e a correspondente compensação de fecho, com efeito líquido zero hoje. Explicar esta consequência antes de confirmar. A alteração do modo de reinício só afeta fronteiras futuras. Testar viragem de mês, mudança de hora, pausas e aplicação fechada. As correções atualizam estatísticas do dia original, sem contar a tarefa duas vezes.

## Recuperação

Prever migrações locais com dados fictícios, cópia de segurança antes de migrações destrutivas e teste de restauro numa instalação isolada. Verificar saldos, versões, isolamento entre crianças, tarefas abertas e próximo alarme após restauro. Um restauro de teste nunca envia notificações reais nem reativa sessões antigas.
