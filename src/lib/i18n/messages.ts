// Notification texts, generated on the server in the language of each
// receiving device. Lock-screen texts stay generic: no names, notes or points.

import type { Lang } from '../protocol'

export type PushKind =
  | 'start'
  | 'warn120'
  | 'warn30'
  | 'timeUpChild'
  | 'checkTaskParent'
  | 'declared'
  | 'result'
  | 'durationChanged'
  | 'cancelled'
  | 'restarted'
  | 'returned'
  | 'noConfirm'
  | 'deliveryImpossible'
  | 'scheduleConflict'
  | 'scheduleMissed'
  | 'exchanged'
  | 'test'

const TEXT: Record<PushKind, Record<Lang, string>> = {
  start: { 'pt-PT': 'Tens uma tarefa nova', 'en-US': 'You have a new task' },
  warn120: { 'pt-PT': 'Faltam 2 minutos', 'en-US': '2 minutes left' },
  warn30: { 'pt-PT': 'Faltam 30 segundos', 'en-US': '30 seconds left' },
  timeUpChild: { 'pt-PT': 'O tempo acabou', 'en-US': "Time's up" },
  checkTaskParent: { 'pt-PT': 'O tempo de uma tarefa acabou. Verifica a tarefa', 'en-US': 'A task ran out of time. Check the task' },
  declared: { 'pt-PT': 'Há uma tarefa para avaliar', 'en-US': 'There is a task to review' },
  result: { 'pt-PT': 'A tua tarefa foi avaliada', 'en-US': 'Your task was reviewed' },
  durationChanged: { 'pt-PT': 'A duração da tarefa mudou', 'en-US': 'The task time changed' },
  cancelled: { 'pt-PT': 'A tarefa foi cancelada', 'en-US': 'The task was cancelled' },
  restarted: { 'pt-PT': 'A tarefa recomeçou do zero', 'en-US': 'The task started again from zero' },
  returned: { 'pt-PT': 'Continua a tarefa', 'en-US': 'Keep going with the task' },
  noConfirm: { 'pt-PT': 'O aparelho da criança ainda não confirmou o aviso', 'en-US': "The child's device has not confirmed the alert yet" },
  deliveryImpossible: { 'pt-PT': 'Não é possível avisar o aparelho da criança', 'en-US': "The child's device cannot be alerted" },
  scheduleConflict: { 'pt-PT': 'Há um conflito na agenda', 'en-US': 'There is a schedule conflict' },
  scheduleMissed: { 'pt-PT': 'Um início agendado não aconteceu', 'en-US': 'A scheduled start did not happen' },
  exchanged: { 'pt-PT': 'Houve uma troca de pontos por tempo', 'en-US': 'Points were exchanged for time' },
  test: { 'pt-PT': 'Aviso de teste do XkyTick', 'en-US': 'XkyTick test alert' },
}

export function pushText(kind: PushKind, lang: Lang): { title: string; body: string } {
  return { title: 'XkyTick', body: TEXT[kind][lang] ?? TEXT[kind]['en-US'] }
}
