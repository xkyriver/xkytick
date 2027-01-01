// "Report a problem": an email the parent sends from Gmail or their own mail
// program. Nothing typed here goes to our server, which keeps no free text.
// The details never have names, tasks, points, the account or an address:
// errors are listed by kind and time only.

export const SUPPORT = 'support@xkytick.xkyriver.com'

/** Longer mailto: addresses are cut or refused by some mail programs. */
const MAX_MAILTO = 1900
/** Google refuses addresses much longer than this. */
const MAX_GMAIL = 6000
const MAX_PROBLEMS = 10

interface Problem {
  time: string
  kind: string
  times: number
}

/** The errors since the app opened, newest last. In memory only. */
let problems: Problem[] = []

/** What kind of error it is, never its text: a refusal's code (ApiError) or the error's type. */
export function problemKind(err: unknown): string {
  const { code, name } = (err ?? {}) as { code?: unknown; name?: unknown }
  const kind = typeof code === 'string' ? code : name
  return typeof kind === 'string' && /^[A-Za-z]{1,40}$/.test(kind) ? kind : 'other'
}

export function noteProblem(err: unknown, now = new Date()): void {
  const kind = problemKind(err)
  const time = `${now.toISOString().slice(0, 16)}Z`
  const last = problems.at(-1)
  if (last?.kind === kind) problems[problems.length - 1] = { time, kind, times: last.times + 1 }
  else problems = [...problems, { time, kind, times: 1 }].slice(-MAX_PROBLEMS)
}

export const clearProblems = (): void => void (problems = [])

export interface Context {
  version: string
  userAgent: string
  language: string
  installed: boolean
  online: boolean
  live: boolean
  alerts: string
}

/** The technical details, in English whatever the language, exactly as they are sent. */
export function details(c: Context): string {
  return [
    `XkyTick ${c.version}`,
    `Browser: ${c.userAgent.slice(0, 250)}`,
    `Language: ${c.language}`,
    `Installed: ${c.installed ? 'yes' : 'no'}`,
    `Network: ${c.online ? 'online' : 'offline'}, live updates ${c.live ? 'on' : 'off'}`,
    `Alerts: ${c.alerts}`,
    problems.length ? 'Recent errors:' : 'Recent errors: none',
    ...problems.map((p) => `- ${p.time} ${p.kind}${p.times > 1 ? ` (${p.times} times)` : ''}`),
  ].join('\n')
}

export const compose = (message: string, technical: string | null): string => (technical === null ? message.trim() : `${message.trim()}\n\n---\n${technical}`)

/**
 * The address of a new Gmail message with the report, or null when it is too
 * long for one. Google first asks which account to use: Gmail alone would take
 * the one signed in first, and we do not keep the parent's address.
 */
export function gmail(subject: string, body: string): string | null {
  const message = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(SUPPORT)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  const url = `https://accounts.google.com/AccountChooser?service=mail&continue=${encodeURIComponent(message)}`
  return url.length <= MAX_GMAIL ? url : null
}

/**
 * The same message on a phone, where Gmail's web page ignores it and shows the
 * inbox (seen on an iPhone, 01/01/2027). On an iPhone it opens Gmail's own app,
 * with an address Google does not document; on Android, mailto: does.
 */
export function gmailApp(subject: string, body: string, ios: boolean): string | null {
  const mail = mailto(subject, body)
  return mail && ios ? `googlegmail:///co?to=${encodeURIComponent(SUPPORT)}&${mail.slice(mail.indexOf('?') + 1)}` : mail
}

/** The address that opens the mail program, or null when the report is too long for one. */
export function mailto(subject: string, body: string): string | null {
  // Mail programs expect CRLF between lines (RFC 6068).
  const url = `mailto:${SUPPORT}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`
  return url.length <= MAX_MAILTO ? url : null
}
