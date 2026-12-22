<script lang="ts">
  // The child's start screen when no task is open: who they are, what comes
  // next, what was done today and the last result. One glance, no scrolling.
  import { app } from '../../lib/store.svelte'
  import { clock } from '../../lib/clock.svelte'
  import { get } from '../../lib/api'
  import { t } from '../../lib/i18n/index.svelte'
  import { dateTime, duration, signed, weekdays } from '../../lib/format'
  import { exchangeToday } from '../../lib/exchange'
  import { localDate } from '../../domain/calendar'
  import type { ChildState, ResultView } from '../../lib/protocol'
  import { go } from '../../lib/router.svelte'
  import Mascot from './theme/Mascot.svelte'

  const s = $derived(app.state as ChildState)
  const c = $derived(s.child!)
  const zone = $derived(s.settings.zone)

  let done = $state<ResultView[]>([])
  $effect(() => {
    void s.version
    get<ResultView[]>(`/api/history?child=${encodeURIComponent(c.id)}`)
      .then((r) => (done = r))
      .catch(() => undefined) // the rest of the screen does not depend on it
  })
  const today = $derived(localDate(clock.now, zone))
  const todays = $derived(done.filter((r) => r.decision !== 'void' && localDate(r.completedAt, zone) === today).reverse())

  const last = $derived(c.lastResult)
  /** A result just given comes first, large; later it is one line among the others. */
  const fresh = $derived(!!last && clock.now - last.evaluatedAt < 10 * 60_000)
  const lateSeconds = $derived(last ? Math.max(0, Math.round((last.activeMs - last.durationMs) / 1000)) : 0)

  const mood = $derived(fresh && last ? (last.decision === 'approve' ? 'happy' : 'calm') : 'hello')
  const says = $derived(
    !fresh || !last ? t('No task right now') : last.decision === 'approve' ? t('Well done!') : last.decision === 'reject' ? t('The next one is a new chance.') : t('All good. Nothing changed.'),
  )
  const next = $derived(c.ready[0] ?? null)
  const rules = $derived(s.settings.exchange)
  const day = $derived(exchangeToday(s, clock.now))
  const doors = $derived([
    ['/history', '📜', t('History')],
    ['/progress', '📊', t('Progress')],
    ['/theme', '🎨', t('Themes')],
    ['/settings', '🔔', t('Alerts')],
  ])
</script>

{#snippet outcome(r: ResultView)}
  {#if r.decision === 'void'}
    <p>{t('The task was cancelled. Your points stayed the same.')}</p>
  {:else if r.decision === 'neutral'}
    <p>{t('No points this time. Your points stayed the same.')}</p>
  {:else}
    <p class="result-points {r.points > 0 ? 'points-pos' : 'points-neg'}">{signed(r.points)}</p>
    {#if r.decision === 'reject' && lateSeconds > 0}
      <p>{lateSeconds < 60 ? t('It went {n} s over the time.', { n: lateSeconds }) : t('It went {n} min over the time.', { n: Math.ceil(lateSeconds / 60) })}</p>
    {/if}
  {/if}
  {#if r.note}<p class="note">“{r.note}”</p>{/if}
{/snippet}

<section class="card hello">
  <Mascot {mood} size={92} />
  <div>
    <h1>{t('Hi, {name}!', { name: c.nickname })} <span aria-hidden="true">{c.avatar}</span></h1>
    <p class="says">{says}</p>
    <p class="balance">★ <strong class="num">{c.balance}</strong> {t('points')}</p>
  </div>
</section>

{#if fresh && last}
  <section class="card result {last.decision === 'approve' ? 'good' : ''}" aria-labelledby="res-h">
    <h2 id="res-h">{last.icon} {last.name}{#if last.decision === 'approve'}<span class="party" aria-hidden="true">🎉</span>{/if}</h2>
    {@render outcome(last)}
  </section>
{/if}

<section class="card line">
  <span class="pic" aria-hidden="true">{next ? next.icon : c.nextSchedule ? '⏰' : '🌈'}</span>
  <div>
    <h2>{t('Next')}</h2>
    <p>
      {#if next}{t('{name}. The parent will start it.', { name: next.name })}
      {:else if c.nextSchedule}{c.nextSchedule.name} · {c.nextSchedule.localDate === today ? c.nextSchedule.localTime : dateTime(c.nextSchedule.dueAt, zone)}
      {:else}{t('Nothing planned. Enjoy!')}{/if}
    </p>
  </div>
</section>

<section class="card line">
  <span class="pic" aria-hidden="true">✅</span>
  <div>
    <h2>{t('Done today')}{#if todays.length}: <span class="num">{todays.length}</span>{/if}</h2>
    {#if todays.length}
      <ul class="today">{#each todays.slice(-7) as r (r.taskId)}<li title={r.name}><span aria-hidden="true">{r.icon}</span><span class="sr-only">{r.name}</span></li>{/each}</ul>
    {:else}<p>{t('Nothing yet.')}</p>{/if}
  </div>
</section>

{#if last && !fresh && last.decision !== 'void'}
  <section class="card line">
    <span class="pic" aria-hidden="true">{last.icon}</span>
    <div><h2>{t('Last task')}</h2><p>{last.name}</p></div>
    <strong class="num end {last.points > 0 ? 'points-pos' : last.points < 0 ? 'points-neg' : ''}">{signed(last.points)}</strong>
  </section>
{/if}

{#if rules.enabled}
  <button class="card line exchange" onclick={() => go('/exchange')}>
    <span class="pic" aria-hidden="true">🎁</span>
    <span class="what">
      <strong>{t('Exchange points for time')}</strong>
      <span>
        {#if !day.open}{t('Days: {days}', { days: weekdays(rules.days) })}
        {:else if c.balance > 0}{t('You can get up to {time}', { time: duration(c.balance * rules.minutesPerPoint) })}
        {:else}{t('Each point is worth {time}.', { time: duration(rules.minutesPerPoint) })}{/if}
      </span>
    </span>
    <span class="end" aria-hidden="true">›</span>
  </button>
{/if}

<nav class="doors" aria-label={t('Sections')}>
  {#each doors as [path, pic, label] (path)}
    <button onclick={() => go(path)}><span aria-hidden="true">{pic}</span>{label}</button>
  {/each}
</nav>

<style>
  .card {
    margin-bottom: 0.7rem;
  }
  h2 {
    font-size: 1.05rem;
    margin: 0;
  }
  p {
    margin: 0;
  }
  .hello {
    display: flex;
    gap: 0.8rem;
    align-items: center;
  }
  .hello h1 {
    margin: 0;
  }
  .says {
    color: var(--muted);
  }
  .balance {
    font-size: 1.35rem;
    margin-top: 0.2rem;
  }
  .balance strong {
    font-size: 1.7rem;
  }
  .result {
    text-align: center;
  }
  .result.good {
    background: var(--green-bg);
    animation: pop 0.35s ease-out;
  }
  @keyframes pop {
    from {
      transform: scale(0.92);
    }
  }
  .result-points {
    font-size: 3.4rem;
    line-height: 1.1;
  }
  .party {
    margin-left: 0.4rem;
  }
  .note {
    font-style: italic;
    margin-top: 0.3rem;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    padding: 0.7rem 1rem;
  }
  .pic {
    font-size: 1.9rem;
    line-height: 1;
  }
  .end {
    margin-left: auto;
    font-size: 1.4rem;
  }
  .today {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    list-style: none;
    margin: 0.2rem 0 0;
    padding: 0;
    font-size: 1.45rem;
    line-height: 1.2;
  }
  .exchange {
    width: 100%;
    justify-content: flex-start;
    text-align: left;
  }
  .what {
    display: grid;
  }
  .doors {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.5rem;
  }
  .doors button {
    flex-direction: column;
    gap: 0.1rem;
    padding: 0.5rem 0.1rem;
    font-size: 0.86rem;
    font-weight: 600;
  }
  .doors span {
    font-size: 1.5rem;
    line-height: 1.1;
  }
</style>
