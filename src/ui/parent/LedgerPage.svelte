<script lang="ts">
  import { app } from '../../lib/store.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import { get } from '../../lib/api'
  import { clock as fmt, dateTime, duration, signed } from '../../lib/format'
  import { route } from '../../lib/router.svelte'
  import type { LedgerRow, ParentState, TaskDetail } from '../../lib/protocol'
  import type { Decision } from '../../domain/scoring'
  import { NOTES } from '../../lib/catalogue'
  import { act, lastRefusal } from './act.svelte'
  import NotePicker from './NotePicker.svelte'
  import { selection } from './selection.svelte'
  import Ledger from '../shared/Ledger.svelte'
  import Feedback from './Feedback.svelte'

  const s = $derived(app.state as ParentState)
  const child = $derived(s.children.find((c) => c.id === selection.childId) ?? s.children[0])

  let delta = $state<number | null>(null)
  let note = $state('')

  let detail = $state<TaskDetail | null>(null)
  let adj = $state<{ id: string; childId: string; value: number; note: string; revision: number } | null>(null)
  let exchange = $state<LedgerRow | null>(null)
  let newDecision = $state<Decision>('approve')
  let newNote = $state('')
  let reason = $state('')
  let confirmVoid = $state(false)
  const current = $derived(detail?.evaluations.at(-1))

  /** Only the latest opening may fill the panel: a slow answer for an earlier row is dropped. */
  let opening = 0
  /** Answers arriving after this screen was left (another child, another tab) are dropped. */
  let alive = true
  $effect(() => () => {
    alive = false
  })

  async function openTask(id: string) {
    adj = null
    exchange = null
    const ticket = ++opening
    const d = await get<TaskDetail>(`/api/task?id=${encodeURIComponent(id)}`)
    if (ticket !== opening || !alive) return
    // A direct link to another child's task selects that child (the screen restarts for them).
    if (child && d.task.childId !== child.id) {
      selection.childId = d.task.childId
      return
    }
    detail = d
    const cur = detail.evaluations.at(-1)
    newDecision = cur && cur.decision !== 'void' ? cur.decision : 'approve'
    newNote = NOTES.id(cur?.note) ?? ''
    reason = ''
    confirmVoid = false
  }

  async function openRow(r: LedgerRow) {
    exchange = null
    if (r.origin.startsWith('task:')) await openTask(r.origin.slice(5))
    else if (r.kind === 'exchange') {
      detail = null
      adj = null
      opening++
      exchange = r
    }
    else if (r.origin.startsWith('adj:')) {
      detail = null
      confirmVoid = false
      // Edit the entry's current total and note, whichever of its lines was opened.
      opening++
      adj = { id: r.origin.slice(4), childId: child.id, value: r.currentValue ?? r.delta, note: NOTES.id(r.note) ?? '', revision: r.currentRevision ?? 0 }
    }
  }

  $effect(() => {
    const id = route.params.get('task')
    if (id) void openTask(id)
  })

  async function adjust(sign: 1 | -1) {
    if (!child || !delta) return
    const r = await act({ type: 'adjust', childId: child.id, delta: sign * Math.abs(Math.round(delta)), note }, t('Points updated.'))
    if (r) {
      delta = null
      note = ''
    }
  }

  async function revise() {
    if (!detail || !child || detail.task.childId !== child.id) return
    const cur = detail.evaluations.at(-1)!
    if (cur.decision === newDecision) await act({ type: 'editNote', childId: child.id, taskId: detail.task.id, version: detail.task.version, note: newNote }, t('Note saved. Points unchanged.'))
    else await act({ type: 'reviseEvaluation', childId: child.id, taskId: detail.task.id, version: detail.task.version, decision: newDecision, note: newNote, reason }, t('Decision corrected.'))
    await openTask(detail.task.id)
  }

  /** Saves or deletes the open adjustment; if it changed meanwhile, shows its current values instead. */
  async function adjustmentAct(kind: 'edit' | 'void') {
    if (!adj || !child || adj.childId !== child.id) {
      adj = null
      return
    }
    const a = adj
    const r =
      kind === 'edit'
        ? await act({ type: 'editAdjustment', childId: a.childId, adjustmentId: a.id, revision: a.revision, delta: Math.round(Number(a.value)), note: a.note }, t('Saved.'))
        : await act({ type: 'voidAdjustment', childId: a.childId, adjustmentId: a.id, revision: a.revision }, t('Deleted. Points reversed.'))
    if (r) {
      adj = null
      return
    }
    const e = lastRefusal.error
    if (e?.code === 'entryChanged' && e.params) {
      const p = e.params as { revision: number; value: number; note: string }
      adj = { id: a.id, childId: a.childId, value: p.value, note: NOTES.id(p.note) ?? '', revision: p.revision }
      confirmVoid = false
    }
  }
</script>

<h1>{t('Points')}{child ? ` · ${child.nickname}` : ''}</h1>
<Feedback />
{#if child}
  <div class="layout">
    <div>
      <section class="card">
        <h2>{t('Give or take points')}</h2>
        <div class="field-row">
          <div><label for="adj-n">{t('Points')}</label><input id="adj-n" type="number" min="1" step="1" bind:value={delta} /></div>
          <div><label for="adj-note">{t('Reason (visible to the child)')}</label><NotePicker id="adj-note" bind:value={note} /></div>
        </div>
        <div class="row" style="margin-top: 0.5rem">
          <button class="primary" disabled={!delta} onclick={() => adjust(1)}>＋ {t('Give')}</button>
          <button disabled={!delta} onclick={() => adjust(-1)}>− {t('Take')}</button>
        </div>
        <p class="small muted">{t('A negative balance has no automatic consequence.')}</p>
      </section>
      <Ledger childId={child.id} zone={s.settings.zone} editable={true} onOpen={openRow} />
    </div>
    <div>
      {#if detail}
        <section class="card">
          <div class="spread"><h2>{detail.task.icon} {detail.task.name}</h2><button class="link" onclick={() => (detail = null)}>{t('Close')}</button></div>
          {#if detail.deleted}<p class="badge warn">{t('Deleted')}</p>{/if}
          <p class="small">{t('Planned {d} · value ±{v}', { d: fmt(detail.task.durationMs), v: detail.task.value })}</p>
          <h3>{t('Decisions')}</h3>
          <ol class="small">
            {#each detail.evaluations as e (e.revision)}
              <li>
                {dateTime(e.evaluatedAt, s.settings.zone)} · {e.decision === 'approve' ? t('Approved') : e.decision === 'reject' ? t('Rejected') : e.decision === 'neutral' ? t('Neutral') : t('Deleted')}
                <strong>{signed(e.points)}</strong> · {t('time {a} of {b}', { a: fmt(e.activeMs), b: fmt(e.durationMs) })} ({e.activeMs <= e.durationMs ? t('on time') : t('late')})
                {#if e.timeBasis}· {e.timeBasis === 'receipt' ? t('time at the server') : t('time of the tap')}{/if}
                {#if e.reason}<br /><span class="muted">{t('Reason: {r}', { r: e.reason })}</span>{/if}
              </li>
            {/each}
          </ol>
          {#if detail.declarations.length}
            <h3>{t('“I’m done!” taps')}</h3>
            <ul class="small">
              {#each detail.declarations as d (d.id)}
                <li>{dateTime(d.tapAt, s.settings.zone)} · {t('attempt {n}', { n: d.attempt })} · {d.status === 'applied' ? (d.confidence === 'confirmed' ? t('confirmed') : t('uncertain time')) : d.status === 'stale' ? t('ignored (attempt had changed)') : t('repeated')}</li>
              {/each}
            </ul>
          {/if}
          {#if current && !detail.deleted && detail.task.state === 'evaluated'}
            <h3>{t('Correct')}</h3>
            <div class="row" role="radiogroup" aria-label={t('Decision')}>
              {#each [['approve', t('Approve')], ['reject', t('Reject')], ['neutral', t('Neutral (0)')]] as [d, label] (d)}
                <button role="radio" aria-checked={newDecision === d} class={{ primary: newDecision === d }} onclick={() => (newDecision = d as Decision)}>{label}</button>
              {/each}
            </div>
            <label for="rv-note">{t('Note for the child')}</label>
            <NotePicker id="rv-note" bind:value={newNote} />
            {#if newDecision !== current.decision}
              <label for="rv-reason">{t('Reason for the correction (optional)')}</label>
              <NotePicker id="rv-reason" bind:value={reason} />
            {/if}
            <div class="row" style="margin-top: 0.5rem">
              <button class="primary" onclick={revise}>{t('Save')}</button>
              {#if confirmVoid}
                <span class="small">{t('Delete this review? Its points are reversed once; the history keeps the record.')}</span>
                <button class="danger" onclick={async () => { await act({ type: 'voidEvaluation', childId: child.id, taskId: detail!.task.id, version: detail!.task.version, reason }, t('Deleted. Points reversed.')); await openTask(detail!.task.id) }}>{t('Delete')}</button>
                <button onclick={() => (confirmVoid = false)}>{t('Cancel')}</button>
              {:else}
                <button class="danger" onclick={() => (confirmVoid = true)}>{t('Delete')}</button>
              {/if}
            </div>
            <p class="small muted">{t('A correction moves only the difference. Correcting a closed period keeps today’s balance.')}</p>
          {/if}
        </section>
      {:else if exchange}
        <section class="card">
          <div class="spread"><h2>🎁 {t('Exchange for {time}', { time: duration(exchange.minutes ?? 0) })}</h2><button class="link" onclick={() => (exchange = null)}>{t('Close')}</button></div>
          <p>{dateTime(exchange.at, s.settings.zone)} · {signed(exchange.delta)}</p>
          <p class="small muted">{t('Undoing gives the points back to the child. The history keeps both lines.')}</p>
          <button class="danger" onclick={async () => { await act({ type: 'voidExchange', childId: child.id, exchangeId: exchange!.origin.slice('exchange:'.length) }, t('Exchange undone. The points are back.')); exchange = null }}>{t('Undo the exchange')}</button>
        </section>
      {:else if adj}
        <section class="card">
          <div class="spread"><h2>{t('Adjustment')}</h2><button class="link" onclick={() => (adj = null)}>{t('Close')}</button></div>
          <label for="ad-v">{t('Points (total of this entry)')}</label>
          <input id="ad-v" type="number" step="1" bind:value={adj.value} />
          <label for="ad-n">{t('Reason')}</label>
          <NotePicker id="ad-n" bind:value={adj.note} />
          <div class="row" style="margin-top: 0.5rem">
            <button class="primary" onclick={() => adjustmentAct('edit')}>{t('Save')}</button>
            {#if confirmVoid}
              <button class="danger" onclick={() => adjustmentAct('void')}>{t('Delete')}</button>
              <button onclick={() => (confirmVoid = false)}>{t('Cancel')}</button>
            {:else}
              <button class="danger" onclick={() => (confirmVoid = true)}>{t('Delete')}</button>
            {/if}
          </div>
        </section>
      {:else}
        <p class="muted small">{t('Open an entry to see details, correct or delete it.')}</p>
      {/if}
    </div>
  </div>
{/if}

<style>
  .layout {
    display: grid;
    gap: 1rem;
  }
  @media (min-width: 900px) {
    .layout {
      grid-template-columns: 1.3fr 1fr;
    }
  }
</style>
