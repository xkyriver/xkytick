# Plano de desenvolvimento e entrega

O objetivo da primeira versão é usar uma rotina real de manhã com os dois telefones, conseguir avaliar também no computador e confiar no histórico. Todas as fases abaixo fazem parte da primeira versão familiar. Cada fase produz evidência que outro agente consegue rever.

## Fase 0 · Reduzir o risco dos alertas

- Confirmar o iOS instalado no iPhone X e no 16e e registar browser e versão no Android. Verificar quotas disponíveis e compatibilidade da biblioteca Web Push com o Worker.
- Preparar em ambiente de teste isolado uma PWA mínima instalável por HTTPS com um aviso imediato, um alarme curto persistido, receção técnica, abertura e um teste de melodia após gesto. Usar dados fictícios. Nunca testar em produção de outro projeto.
- Ensaiar a aplicação aberta, fechada normalmente, ecrã bloqueado, Concentração, recusa de permissão e ausência de rede. Medir separadamente envio, receção, abertura e som ouvido. Confirmar também login na instalação do pai e emparelhamento dentro da instalação infantil.
- **Saída**. Matriz de resultados reais por aparelho, limitações, consumo e alternativa visual. Se não houver aparelhos ou origem de teste autorizada, marcar o ensaio pendente e avançar com os testes locais independentes. Manter a PWA obrigatória. Não confundir uma simulação com validação em iOS.

## Fase 1 · Regras antes dos ecrãs

- Implementar o domínio com tempo controlado, transições, cálculo único da proposta, calendário, operações de edição, extrato e estatísticas. Traduzir primeiro os exemplos de [requisitos](REQUIREMENTS.md) em testes de tabela.
- Fixar as interfaces para relógio, persistência, identidade e notificações. Usar eventos e horários simulados. Incluir pt-PT e en-US desde o primeiro ecrã.
- **Saída**. Testes reproduzíveis em milissegundos sem esperar dez minutos reais. Cobrir limites exatos, competências dos dois perfis e saldo reconstruível.

## Fase 2 · Uma tarefa de ponta a ponta

- Criar o Worker e o objeto familiar com esquema versionado, sessões do pai, dispositivo do filho, QR e revogação. Servir a PWA no mesmo domínio da API.
- Percurso mínimo com tarefa avulsa, botão de conclusão, avaliação, nota e extrato nos dois dispositivos. Integrar atualização ao vivo, alarme de fim e avisos reais da fase 0. Simular o fornecedor de push nos testes automatizados.
- **Saída**. Demonstração com dois contextos de browser independentes e uma sessão do pai no computador. Fechar os clientes e reabrir sem perda de estado. Confirmar que duas avaliações simultâneas produzem um movimento.

## Fase 3 · Rotina completa e exceções

- Biblioteca, cópia editável, agenda, sequências, conflitos, alterações de tempo, pausa, retoma, reinício, cancelamento e avaliação antecipada.
- Implementar avisos intermédios configuráveis, falta de confirmação, recuperação sem rede e deteção de comandos obsoletos. Ensaiar falhas de processo antes e depois do envio.
- **Saída**. Completar uma rotina de três etapas com pausa, conclusão prematura devolvida e alteração de duração. Provar que nenhuma etapa avança sem a escolha explícita do pai.

## Fase 4 · Extrato, progresso e experiência infantil

- Ajustes, edição, anulação, modos de reinicialização, notas, filtros, estatísticas e gráfico infantil. Validar o recálculo com uma semana fictícia que inclua dias sem tarefas.
- Afinar som, acessibilidade, idioma por dispositivo, ecrãs pequenos, navegação no computador e mensagens de erro. Documentar associação de aparelho novo e recuperação do acesso.
- **Saída**. Conferir os saldos linha a linha, os gráficos e o comportamento nas duas línguas. Demonstrar os fluxos completos sem depender de cor ou som.

## Fase 5 · Revisão e piloto familiar

- Executar a [matriz de aceitação](ACCEPTANCE_CRITERIA.md), fazer revisão de autorização, cache, concorrência, consumo e restauro. Repetir os testes físicos sobre a versão final. Medir atrasos observados sem prometer um prazo de entrega que depende do sistema operativo.
- Documentar instalação, desenvolvimento local, configuração sem segredos, migrações, recuperação e reversão da versão. Distinguir problemas de implementação de limites da plataforma.
- **Saída**. Entregar alterações para revisão independente com comando, resultado e evidência por cenário. Só considerar validado o que foi efetivamente ensaiado. Separar autorização de publicação de desenvolvimento local.

## Para uma futura abertura do código

Isolar textos de marca, opções de instalação, credenciais e dados. Confirmar licenças de bibliotecas, ilustrações e sons. Preparar dados de exemplo e instruções para outra família instalar a sua instância. Adiar distribuição pública, registo aberto, gestão de várias famílias na mesma instância e escolha de licença até decisão do proprietário. A modelação permite mais filhos sem expor dados entre perfis. Não desenvolver castigos.
