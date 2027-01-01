// What changed in each version, in plain words, for the parent's Settings.
// Newest first. CHANGELOG.md has the full list; publishing is refused when
// either lacks the current version (scripts/release.mjs).
import type { Lang } from './protocol'

export interface Release {
  version: string
  /** Day it was published, YYYY-MM-DD. */
  date: string
  news: Record<Lang, string[]>
}

export const NEWS: Release[] = [
  {
    version: '0.17.2',
    date: '2027-01-01',
    news: {
      'pt-PT': ['No telemóvel, «Abrir no Gmail» abre a app de email com o relatório já escrito, em vez da caixa de entrada no browser.'],
      'en-US': ['On a phone, “Open in Gmail” opens the mail app with the report already written, instead of the inbox in the browser.'],
    },
  },
  {
    version: '0.17.1',
    date: '2027-01-01',
    news: {
      'pt-PT': ['Ao reportar um problema, «Abrir no Gmail» pergunta que conta Google queres usar.'],
      'en-US': ['When reporting a problem, “Open in Gmail” asks which Google account you want to use.'],
    },
  },
  {
    version: '0.17.0',
    date: '2027-01-01',
    news: {
      'pt-PT': ['Nas Definições, «Sobre» diz o que é a app, quem a faz e em que versão está, com a privacidade, os termos e o código-fonte.', 'Depois de uma atualização, o aviso mostra só as novidades que ainda não viste.'],
      'en-US': ['In Settings, “About” says what the app is, who makes it and its version, with the privacy policy, the terms and the source code.', 'After an update, the notice shows only the news you have not seen.'],
    },
  },
  {
    version: '0.16.1',
    date: '2026-12-31',
    news: {
      'pt-PT': ['Nas Definições, a aparência e a língua leem-se por inteiro, e «Novidades» mostra a data da última.'],
      'en-US': ['In Settings, the appearance and the language are read whole, and “What’s new” shows the date of the last news.'],
    },
  },
  {
    version: '0.16.0',
    date: '2026-12-31',
    news: {
      'pt-PT': ['Quando a app demora a carregar, vai mostrando frases divertidas, para se ver que não parou.'],
      'en-US': ['When the app takes a while to load, it shows playful phrases, so you can see it has not stopped.'],
    },
  },
  {
    version: '0.15.0',
    date: '2026-12-31',
    news: {
      'pt-PT': ['No Hoje, um grupo sem tarefas deixa de aparecer. Continua em Organizar.', 'Se perderes dados por engano, podemos recuperá-los até 30 dias depois. O código da família, para pedir ajuda, está em Definições → Dados.'],
      'en-US': ['In Today, a group without tasks no longer appears. It is still in Organize.', 'If you lose data by mistake, we can recover it up to 30 days later. The family code, to ask for help, is in Settings → Data.'],
    },
  },
  {
    version: '0.14.0',
    date: '2026-12-31',
    news: {
      'pt-PT': ['Escolhe claro, escuro ou igual ao aparelho, em Definições → Aparência.', 'Depois de uma atualização com algo novo, a app avisa-te uma vez. A lista está em Definições → Novidades.', 'No fundo de cada ecrã tens a versão, «Reportar um problema», a privacidade, os termos e o código-fonte.'],
      'en-US': ['Choose light, dark or like the device, in Settings → Appearance.', 'After an update with something new, the app tells you once. The list is in Settings → What’s new.', 'At the end of every screen you have the version, “Report a problem”, privacy, terms and the source code.'],
    },
  },
  {
    version: '0.13.0',
    date: '2026-12-31',
    news: {
      'pt-PT': ['Podes reportar um problema por email, em Definições → Reportar um problema. Vês exatamente o que vai, e a app não guarda o que escreves.'],
      'en-US': ['You can report a problem by email, in Settings → Report a problem. You see exactly what goes, and the app does not keep what you write.'],
    },
  },
  {
    version: '0.12.2',
    date: '2026-12-31',
    news: {
      'pt-PT': ['Mais proteção no browser: a app só corre o seu próprio código e usa sempre a ligação segura.'],
      'en-US': ['More protection in the browser: the app runs only its own code and always uses the secure connection.'],
    },
  },
  {
    version: '0.12.1',
    date: '2026-12-31',
    news: {
      'pt-PT': ['«Terminar sessão» está agora no fundo das Definições, para usares outra conta neste aparelho. A família fica como está.'],
      'en-US': ['“Sign out” is now at the end of Settings, to use another account on this device. The family stays as it is.'],
    },
  },
  {
    version: '0.12.0',
    date: '2026-12-31',
    news: {
      'pt-PT': ['Podes apagar uma criança e tudo o que é dela, em Definições → Crianças. As outras crianças e a biblioteca ficam.', 'Se os termos ou a política de privacidade mudarem, a app avisa-te antes. As duas páginas dizem agora quem é o responsável.'],
      'en-US': ['You can erase a child and everything about them, in Settings → Children. The other children and the library stay.', 'If the terms or the privacy policy change, the app tells you before. Both pages now say who is responsible.'],
    },
  },
  {
    version: '0.11.0',
    date: '2026-12-31',
    news: {
      'pt-PT': ['Podes procurar tarefas na Biblioteca, e com o botão 🔍 sempre que escolhes uma tarefa. Basta parte de uma palavra, sem acentos, ou uma palavra parecida: «televisão» encontra «Desligar os ecrãs».', 'O que escreves na pesquisa fica no teu aparelho.'],
      'en-US': ['You can search for tasks in the Library, and with the 🔍 button whenever you choose a task. Part of a word is enough, or a similar word: “television” finds “Turn the screens off”.', 'What you type in the search stays on your device.'],
    },
  },
  {
    version: '0.10.0',
    date: '2026-12-31',
    news: {
      'pt-PT': ['A Biblioteca tem dois quadros, «Em uso» e «Por usar», com todas as tarefas e rotinas. Passa-as de um para o outro quando quiseres: as tuas alterações ficam guardadas.', 'Há 12 rotinas da app, que podes ver por dentro antes de usar. Cada rotina diz se é da app ou criada por ti.', 'Uma rotina da app que tenhas alterado pode voltar ao original, e uma criada por ti pode ser apagada de vez.'],
      'en-US': ['The Library has two boards, “In use” and “Not in use”, with every task and routine. Move them from one to the other whenever you like: your changes are kept.', 'There are 12 routines from the app, which you can look inside before using. Each routine says whether it is from the app or made by you.', 'A routine from the app that you changed can go back to the original, and one made by you can be deleted for good.'],
    },
  },
  {
    version: '0.9.0',
    date: '2026-12-31',
    news: {
      'pt-PT': ['Cada criança tem agora um guardião, com desenho e história. Podes mudá-lo em Definições → Crianças.', 'Tarefas, rotinas, grupos e notas escolhem-se de listas, e cada aparelho mostra-os na sua língua. Para o que não está na lista, há missões numeradas.', 'Já não se escreve texto livre. Os nomes que não estão na lista passaram a «Missão N», e as notas antigas escritas por ti foram apagadas. Pontos e tempos ficaram iguais.'],
      'en-US': ['Each child now has a guardian, with a drawing and a story. You can change it in Settings → Children.', 'Tasks, routines, groups and notes are chosen from lists, and each device shows them in its own language. For anything not listed there are numbered missions.', 'Nothing is typed freely any more. Names not in the list became “Mission N”, and old notes you had typed were erased. Points and times are the same.'],
    },
  },
  {
    version: '0.8.2',
    date: '2026-12-31',
    news: {
      'pt-PT': ['Ao mudar a língua, as tarefas e rotinas de exemplo mudam também de nome. Os nomes que escreveste ficam como estão.'],
      'en-US': ['When you change the language, the ready-made tasks and routines change their names too. Names you wrote stay as they are.'],
    },
  },
  {
    version: '0.8.1',
    date: '2026-12-29',
    news: {
      'pt-PT': ['No ecrã da criança, o cartão da tarefa tem agora a cor do tema escolhido. O verde, o amarelo e o vermelho do tempo ficam no contorno, na barra e no texto.', 'Um ponto escreve-se «1 ponto».'],
      'en-US': ['On the child’s screen, the task card now has the color of the chosen theme. The green, yellow and red of the time are in the outline, the bar and the text.', 'One point is written “1 point”.'],
    },
  },
  {
    version: '0.8.0',
    date: '2026-12-28',
    news: {
      'pt-PT': ['A app está preparada para outras famílias: cada uma entra com a sua conta Google e só vê os seus dados.', 'Há uma política de privacidade e termos de utilização.', 'Os textos falam agora em «crianças» e «os teus pais», para servirem a qualquer família.'],
      'en-US': ['The app is ready for other families: each one signs in with its own Google account and sees only its own data.', 'There is a privacy policy and terms of use.', 'The Portuguese texts now suit any family.'],
    },
  },
  {
    version: '0.7.0',
    date: '2026-12-28',
    news: {
      'pt-PT': ['O endereço da app tem agora uma página de apresentação para quem a visita, com um cartão ao partilhar o link. Nos vossos aparelhos continua a abrir a app.'],
      'en-US': ['The app’s address now has a presentation page for visitors, with a card when the link is shared. On your devices it still opens the app.'],
    },
  },
  {
    version: '0.6.0',
    date: '2026-12-28',
    news: {
      'pt-PT': ['Cores novas, a condizer com o logo: azul-noite, violeta e dourado, no ecrã do pai e nos temas Espaço e Simples.'],
      'en-US': ['New colors to match the logo: night blue, violet and gold, on the parent’s screen and in the Space and Plain themes.'],
    },
  },
  {
    version: '0.5.1',
    date: '2026-12-27',
    news: {
      'pt-PT': ['O foguete aparece no topo do ecrã do pai; tocar nele leva a «Hoje». «Em direto» passa a «Ligado».'],
      'en-US': ['The rocket is at the top of the parent’s screen; tapping it opens Today. “Live” is now “Connected”.'],
    },
  },
  {
    version: '0.5.0',
    date: '2026-12-27',
    news: {
      'pt-PT': ['Definições arrumadas: uma lista curta que mostra como está cada coisa, com um ecrã para cada assunto.'],
      'en-US': ['Tidier Settings: a short list showing how each thing is set, with one screen for each subject.'],
    },
  },
  {
    version: '0.4.0',
    date: '2026-12-27',
    news: {
      'pt-PT': ['Em «Hoje», o botão «Organizar» deixa ordenar tarefas e rotinas e juntá-las em grupos que abrem e fecham.'],
      'en-US': ['In Today, the Organize button lets you order tasks and routines and keep them in groups that open and close.'],
    },
  },
  {
    version: '0.3.0',
    date: '2026-12-27',
    news: {
      'pt-PT': ['Logo novo: um foguete.'],
      'en-US': ['New logo: a rocket.'],
    },
  },
  {
    version: '0.2.0',
    date: '2026-12-27',
    news: {
      'pt-PT': ['Cada publicação passa a ter um número de versão próprio.', 'Esta lista de novidades, nas Definições.'],
      'en-US': ['Each release now has its own version number.', 'This list of what is new, in Settings.'],
    },
  },
  {
    version: '0.1.0',
    date: '2026-12-27',
    news: {
      'pt-PT': [
        'Tarefas e rotinas com tempo, avaliação do pai e pontos.',
        'Avisos no telemóvel e botão para atualizar a app.',
        'Troca de pontos por tempo, com as regras do pai.',
        'Tarefas e rotinas prontas a usar, para começar.',
        'Ecrã inicial da criança com temas e personagens.',
        'A criança pode voltar ao início depois de terminar uma tarefa.',
        'Sem zoom, e um aviso quando o telemóvel está de lado.',
      ],
      'en-US': [
        'Timed tasks and routines, reviewed by the parent, with points.',
        'Alerts on the phone and a button to update the app.',
        'Exchange of points for time, with the parent’s rules.',
        'Ready-made tasks and routines to start with.',
        'A start screen for the child, with themes and characters.',
        'The child can go back to the start screen after finishing a task.',
        'No zoom, and a notice when the phone is on its side.',
      ],
    },
  },
]
