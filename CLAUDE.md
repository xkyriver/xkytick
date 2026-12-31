# XkyTick · Instruções para o agente de desenvolvimento

Quando eu disser 'vê o terminal', verifica se estás dentro do tmux, identifica o painel que não é o do Codex e lê o output com tmux capture-pane apenas para leitura, sem enviar teclas nem alterar nada.

O XkyTick segue as convenções de todas as apps XKYRIVER: `docs/CONVENTIONS.md` no projeto `xkyriver.com`, ao lado deste. O que aqui é diferente, e porquê, está em [DECISIONS.md](DECISIONS.md).

## Mandato e sequência

O proprietário delegará a implementação separadamente. Este conjunto de documentos especifica o trabalho a executar quando essa delegação for feita. Começar por [README](README.md), [requisitos](REQUIREMENTS.md) e [fases](DEVELOPMENT_PLAN.md). Consultar a [matriz de aceitação](ACCEPTANCE_CRITERIA.md) antes de desenhar os testes.

- Respeitar as decisões de produto e distinguir propostas de implementação. Documentar desvios, razões, consequências para o custo ou privacidade e testes que os sustentam.
- Manter PWA, suporte ao iPhone X, Android e computador, pt-PT e en-US, perfis separados e custo adicional previsto de zero. Não implementar castigos. Preparar o código para distribuição futura. Por decisão do proprietário (28/12/2026), a instalação aceita outras famílias: nenhuma pode ver ou alterar dados de outra, e só o proprietário abre ou fecha os registos.
- Usar as outras aplicações apenas como referência. Não depender dos respetivos repositórios para executar a nova app. Não transportar dados, chaves, segredos ou identificadores de produção.
- Priorizar uma tarefa real de ponta a ponta. Validar sempre o tempo no servidor, guardar o toque do filho, garantir decisão exclusiva do pai e impedir lançamentos duplicados. Um vencimento nunca é autorização para debitar o saldo.
- Usar dados fictícios e serviços simulados nos testes automáticos. Para a instalação de teste ou publicação externa, seguir a autorização recebida do proprietário. Não ativar planos pagos.
- Manter as instruções de instalação, configuração, testes e recuperação atualizadas. Registar o que ficou por verificar, em particular quando não houver acesso aos dois iPhones.

## Entrega para revisão independente

Indicar revisão do código, ficheiros alterados, decisões pendentes, comandos executados, resultados, limitações e passos para reproduzir. Mapear A01–A15, B01–B07 e C01–C11 para testes ou evidências. Separar teste automático, simulação e observação em aparelho físico. Usar exemplos anonimizados em capturas.

O revisor deve poder reproduzir uma rotina completa, auditar a evolução do saldo, confirmar os limites entre perfis e verificar as notificações sem aceder a credenciais da família. Cada problema encontrado deve incluir impacto, passos para reproduzir, resultado esperado e observado, referência ao código e sugestão de correção.
