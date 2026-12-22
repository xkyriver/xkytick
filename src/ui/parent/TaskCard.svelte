<script lang="ts">
  import { clock } from '../../lib/clock.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import { clock as fmt, clockUp, minutes, signed, timeOfDay, timeWithSeconds } from '../../lib/format'
  import { view } from '../../lib/task'
  import { lateBlocks, pointsFor, proposal, proposedDecision, type Decision } from '../../domain/scoring'
  import type { ChildSummary, TaskView } from '../../lib/protocol'
  import { act } from './act.svelte'

  let { task, child, zone }: { task: TaskView; child: ChildSummary; zone: string } = $props()

  const v = $derived(view(task, clock.now))
  const deadline = $derived(task.state === 'running' ? clock.now + (task.durationMs - v.T) : null)

  let evaluating = $state(false)
  let decision = $state<Decision | null>(null)
  let note = $state('')
  let basis = $state<'estimate' | 'receipt' | null>(null)
  let changeMin = $state<number | null>(null)
  let confirm = $state<'restart' | 'cancel' | null>(null)
  // Each dialog sends the task version the parent saw when opening it: if the
  // task changed meanwhile (a tap, another device), the server refuses and the
  // screen shows the current state instead of acting on an old one.
  let seenVersion = $state(0)
  let busy = $state(false)

  // The time the decision would use.
  const uncertain = $derived(task.state === 'awaiting' && task.declaration?.confidence === 'uncertain')
  const evalT = $derived(uncertain && basis === 'receipt' && task.declaration ? task.declaration.receiptMs : v.T)
  const prop = $derived(proposal(evalT, task.durationMs, task.value))
  const chosen = $derived<Decision>(decision ?? proposedDecision(evalT, task.durationMs))
  const points = $derived(pointsFor(chosen, evalT, task.durationMs, task.value))
  const isLast = $derived(!task.run || task.run.step >= task.run.steps)

  async function run(cmd: Parameters<typeof act>[0]) {
    busy = true
    await act(cmd)
    busy = false
  }

  function openEvaluate() {
    seenVersion = task.version
    evaluating = true
    decision = null
    basis = null
  }

  async function evaluate(next: boolean) {
    if (uncertain && !basis) return
    busy = true
    const r = await act({ type: 'evaluate', taskId: task.id, version: seenVersion, decision: chosen, expectedPoints: points, note, timeBasis: basis ?? undefined, next })
    busy = false
    if (r) evaluating = false
    else seenVersion = task.version // the refusal refreshed the screen: decide on what is shown now
  }

  // One-tap review: only once the child has told, with a time that needs no
  // choice. The buttons take the place of others when the tap arrives, so they
  // ignore presses for a moment: a finger on its way to Pause decides nothing.
  const quick = $derived(task.state === 'awaiting' && !!task.declaration && !uncertain)
  const SETTLE_MS = 700
  let settled = $state(false)
  let startNext = $state(true)
  $effect(() => {
    settled = false
    if (!quick) return
    const timer = setTimeout(() => (settled = true), SETTLE_MS)
    return () => clearTimeout(timer)
  })

  async function decide(d: Decision) {
    if (!settled || busy) return
    busy = true
    const p = pointsFor(d, v.T, task.durationMs, task.value)
    await act(
      { type: 'evaluate', taskId: task.id, version: task.version, decision: d, expectedPoints: p, note, next: !!task.run && !isLast && startNext },
      d === 'approve' ? t('{name} approved: {p}.', { name: task.name, p: signed(p) }) : t('{name} rejected: {p}.', { name: task.name, p: signed(p) }),
    )
    busy = false
  }

  // Preview of a duration change before confirming (A08).
  const newD = $derived(changeMin === null ? null : Math.round(changeMin * 60_000))
  const previewProp = $derived(newD && newD > 0 ? proposal(v.T, newD, task.value) : null)

  async function applyDuration() {
    if (!newD) return
    await run({ type: 'changeDuration', taskId: task.id, version: seenVersion, durationMs: newD })
    changeMin = null
  }

  const stateLabel = $derived(
    task.state === 'running' ? (v.late > 0 ? t('Running, late') : t('Running')) : task.state === 'paused' ? t('Paused') : task.state === 'awaiting' ? t('Waiting for your review') : task.state,
  )
</script>

<section class="card" aria-labelledby="tc-{task.id}">
  <div class="spread">
    <h2 id="tc-{task.id}">{task.icon} {task.name}</h2>
    <span class="badge {task.state === 'awaiting' ? 'warn' : v.late > 0 ? 'bad' : 'ok'}">{stateLabel}</span>
  </div>
  {#if task.run}<p class="small muted">{t('Routine “{name}”, step {a} of {b}', { name: task.run.name, a: task.run.step, b: task.run.steps })}</p>{/if}

  <div class="grid">
    <div><span class="muted small">{t('Time used')}</span><br /><strong class="num big">{fmt(v.T)}</strong> <span class="muted">/ {fmt(task.durationMs)}</span></div>
    <div>
      {#if v.late > 0}<span class="muted small">{t('Late by')}</span><br /><strong class="num big points-neg">+{fmt(v.late)}</strong>
      {:else}<span class="muted small">{t('Left')}</span><br /><strong class="num big">{clockUp(v.left)}</strong>{/if}
    </div>
    <div><span class="muted small">{t('Proposal now')}</span><br /><strong class="num big {v.proposal > 0 ? 'points-pos' : 'points-neg'}">{signed(v.proposal)}</strong></div>
  </div>
  <p class="small muted">
    {#if task.startedAt}{t('Started at {time}', { time: timeOfDay(task.startedAt, zone) })}{/if}
    {#if deadline} · {t('Deadline {time}', { time: timeOfDay(deadline, zone) })}{/if}
    · {t('Points stay at {n} until you decide.', { n: child.balance })}
  </p>

  <details class="delivery">
    <summary class="small">
      {#if task.openedAt}✓ {t('Opened at {time}', { time: timeWithSeconds(task.openedAt, zone) })}
      {:else if task.receivedAt}✓ {t('Received by the app at {time}', { time: timeWithSeconds(task.receivedAt, zone) })}
      {:else if task.noConfirmAt}<span class="points-neg">⚠ {t('No confirmation from the child’s device.')}</span>
      {:else}… {t('Not confirmed by the app yet')}{/if}
      <span class="muted">· {t('Delivery details')}</span>
    </summary>
    <ul class="checks small">
      <li>{task.startedAt ? '✓' : '…'} {t('Started on the server')}</li>
      <li>
      {#if task.pushSentAt}✓ {t('Sent to the push service at {time}', { time: timeWithSeconds(task.pushSentAt, zone) })}
      {:else if task.pushAvailable}… {t('Not sent to the push service yet')}
      {:else if task.deliveryPossible}– {t('No alerts on the child’s device; the open app shows the task')}
      {:else}✕ {t('No way to alert the child’s device')}{/if}
    </li>
      <li>{task.receivedAt ? '✓' : '…'} {task.receivedAt ? t('Received by the app at {time}', { time: timeWithSeconds(task.receivedAt, zone) }) : t('Not confirmed by the app yet')}</li>
      <li>{task.openedAt ? '✓' : '…'} {task.openedAt ? t('Opened at {time}', { time: timeWithSeconds(task.openedAt, zone) }) : task.receivedAt ? t('Received, not opened yet') : t('Not opened yet')}</li>
      {#if task.noConfirmAt && !task.receivedAt}<li class="points-neg">⚠ {t('No confirmation from the child’s device.')}</li>{/if}
    </ul>
  </details>

  {#if task.state === 'awaiting' && task.declaration}
    <div class="banner small">
      {t('“I’m done!” tapped at {time} after {a}.', { time: timeWithSeconds(task.declaration.tapAt, zone), a: fmt(task.declaration.estimateMs) })}
      {#if task.declaration.confidence === 'uncertain'}
        <br />⚠ {t('Uncertain time: the tap reached the server only at {time} (it would be {a}). Choose the time to use.', { time: timeWithSeconds(task.declaration.receivedAt, zone), a: fmt(task.declaration.receiptMs) })}
      {/if}
    </div>
  {/if}

  {#if quick && !evaluating}
    <div class="quick">
      {#each [['approve', '✓', t('Approve')], ['reject', '✕', t('Reject')]] as [d, mark, label] (d)}
        <button class={{ primary: d === proposedDecision(v.T, task.durationMs) }} disabled={busy} onclick={() => decide(d as Decision)}>
          {mark} {label} <strong class="num">{signed(pointsFor(d as Decision, v.T, task.durationMs, task.value))}</strong>
        </button>
      {/each}
    </div>
    {#if task.run && !isLast}
      <label class="opt"><input type="checkbox" bind:checked={startNext} /> {t('Start the next step right away')}</label>
    {/if}
    <details class="note">
      <summary class="small">{t('Add a note for the child')}</summary>
      <textarea aria-label={t('Note for the child (optional)')} bind:value={note} maxlength="500"></textarea>
    </details>
  {/if}

  {#if !evaluating}
    <div class="row">
      <button class={{ primary: !quick }} onclick={openEvaluate} disabled={busy}>{quick ? t('Review in detail') : task.state === 'awaiting' ? t('Review now') : t('Review')}</button>
      {#if task.state === 'running'}<button onclick={() => run({ type: 'pause', taskId: task.id, version: task.version })} disabled={busy}>⏸ {t('Pause')}</button>{/if}
      {#if task.state === 'paused'}<button onclick={() => run({ type: 'resume', taskId: task.id, version: task.version })} disabled={busy}>▶ {t('Resume')}</button>{/if}
      {#if task.state === 'awaiting'}<button onclick={() => run({ type: 'returnTask', taskId: task.id, version: task.version })} disabled={busy}>↩ {t('Send back to continue')}</button>{/if}
      {#if task.state !== 'awaiting'}
        <button onclick={() => { seenVersion = task.version; changeMin = Number(minutes(task.durationMs)) }} disabled={busy}>⏱ {t('Change time')}</button>
      {/if}
      <button onclick={() => { seenVersion = task.version; confirm = 'restart' }} disabled={busy}>⟲ {t('Restart')}</button>
      <button class="danger" onclick={() => { seenVersion = task.version; confirm = 'cancel' }} disabled={busy}>{t('Cancel task')}</button>
    </div>
  {/if}

  {#if changeMin !== null}
    <div class="card" style="margin-top: 0.75rem">
      <label for="dur-{task.id}">{t('New duration (minutes)')}</label>
      <div class="row">
        <button onclick={() => (changeMin = Math.max(0.5, (changeMin ?? 0) - 1))} aria-label={t('One minute less')}>−1</button>
        <input id="dur-{task.id}" type="number" min="0.5" step="0.5" bind:value={changeMin} style="max-width: 7rem" />
        <button onclick={() => (changeMin = (changeMin ?? 0) + 1)} aria-label={t('One minute more')}>+1</button>
        <button onclick={() => (changeMin = (changeMin ?? 0) + 5)}>+5</button>
      </div>
      {#if previewProp !== null}
        <p class="small">{t('With {d} min the proposal would be {p} (time used {a}).', { d: changeMin ?? 0, p: signed(previewProp), a: fmt(v.T) })}
          {#if newD && newD < v.T}<strong class="points-neg">{t('This is already less than the time used.')}</strong>{/if}</p>
      {/if}
      <div class="row">
        <button class="primary" onclick={applyDuration} disabled={busy || !newD || newD < 10_000}>{t('Confirm')}</button>
        <button onclick={() => (changeMin = null)}>{t('Cancel')}</button>
      </div>
    </div>
  {/if}

  {#if confirm}
    <div class="card" style="margin-top: 0.75rem" role="alertdialog" aria-label={t('Confirm')}>
      <p>{confirm === 'restart' ? t('Start a new attempt from zero? The current time and any “I’m done!” of this attempt are discarded.') : t('Cancel the task? No points are won or lost.')}</p>
      <div class="row">
        <button class="primary" onclick={async () => { const c = confirm; confirm = null; await run(c === 'restart' ? { type: 'restart', taskId: task.id, version: seenVersion } : { type: 'cancel', taskId: task.id, version: seenVersion }) }}>{t('Yes')}</button>
        <button onclick={() => (confirm = null)}>{t('No')}</button>
      </div>
    </div>
  {/if}

  {#if evaluating}
    <div class="card evaluate" style="margin-top: 0.75rem">
      <h3>{t('Review')}</h3>
      {#if uncertain && task.declaration}
        <fieldset>
          <legend>{t('Time to use')}</legend>
          <label class="opt"><input type="radio" name="basis-{task.id}" checked={basis === 'estimate'} onchange={() => (basis = 'estimate')} /> {t('Time of the tap on the device: {a}', { a: fmt(task.declaration.estimateMs) })}</label>
          <label class="opt"><input type="radio" name="basis-{task.id}" checked={basis === 'receipt'} onchange={() => (basis = 'receipt')} /> {t('Time it reached the server: {a}', { a: fmt(task.declaration.receiptMs) })}</label>
        </fieldset>
      {/if}
      <p class="small">
        {t('Planned {d}, used {a}.', { d: fmt(task.durationMs), a: fmt(evalT) })}
        {#if evalT <= task.durationMs}{t('On time: proposal +{v}.', { v: task.value })}
        {:else}{t('Late by {l}: {k} × {d} block(s) started, proposal {p}.', { l: fmt(evalT - task.durationMs), k: lateBlocks(evalT, task.durationMs), d: fmt(task.durationMs), p: signed(prop) })}{/if}
      </p>
      <fieldset>
        <legend>{t('Decision')}</legend>
        {#each [['approve', t('Approve')], ['reject', t('Reject')], ['neutral', t('Neutral (0)')]] as [d, label] (d)}
          <label class="opt">
            <input type="radio" name="dec-{task.id}" checked={chosen === d} onchange={() => (decision = d as Decision)} />
            {label} <strong class="num">{signed(pointsFor(d as Decision, evalT, task.durationMs, task.value))}</strong>
            {#if d === proposedDecision(evalT, task.durationMs)}<span class="badge ok small">{t('proposal')}</span>{/if}
          </label>
        {/each}
      </fieldset>
      <label for="note-{task.id}">{t('Note for the child (optional)')}</label>
      <textarea id="note-{task.id}" bind:value={note} maxlength="500"></textarea>
      <p class="small">{t('Points after the decision: {a} → {b}', { a: child.balance, b: child.balance + points })}</p>
      <div class="row">
        {#if task.run && !isLast}
          <button class="primary" onclick={() => evaluate(true)} disabled={busy || (uncertain && !basis)}>{t('Review and start the next')}</button>
          <button onclick={() => evaluate(false)} disabled={busy || (uncertain && !basis)}>{t('Only review')}</button>
        {:else if task.run}
          <button class="primary" onclick={() => evaluate(false)} disabled={busy || (uncertain && !basis)}>{t('Review and finish routine')}</button>
        {:else}
          <button class="primary" onclick={() => evaluate(false)} disabled={busy || (uncertain && !basis)}>{t('Confirm decision')}</button>
        {/if}
        <button onclick={() => (evaluating = false)}>{t('Back')}</button>
      </div>
    </div>
  {/if}
</section>

<style>
  .quick {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }
  .quick button {
    min-height: 60px;
    font-size: 1.1rem;
    font-weight: 600;
  }
  .note {
    margin-bottom: 0.75rem;
  }
  .note summary {
    cursor: pointer;
    min-height: 44px;
    display: flex;
    align-items: center;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
    margin: 0.5rem 0;
  }
  .big {
    font-size: 1.5rem;
  }
  .checks {
    list-style: none;
    padding: 0;
    margin: 0.25rem 0 0;
  }
  .delivery {
    margin: 0.5rem 0 0.75rem;
  }
  .delivery summary {
    cursor: pointer;
    min-height: 44px;
    display: flex;
    align-items: center;
    gap: 0.3rem;
    flex-wrap: wrap;
  }
  @media (max-width: 480px) {
    .grid .big {
      font-size: 1.25rem;
    }
  }
  fieldset {
    border: 1px solid var(--line);
    border-radius: 10px;
    margin: 0.5rem 0;
  }
  .opt {
    font-weight: 400;
    display: flex;
    gap: 0.5rem;
    align-items: center;
    min-height: 44px;
    margin: 0;
  }
  .opt input {
    width: auto;
    min-height: auto;
  }
</style>
