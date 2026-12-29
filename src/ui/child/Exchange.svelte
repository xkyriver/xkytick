<script lang="ts">
  // The child turns points into time. The server checks the day, the rate and the
  // balance; this screen only offers what it would accept.
  import { app, refresh } from '../../lib/store.svelte'
  import { clock } from '../../lib/clock.svelte'
  import { ApiError, command, uuid } from '../../lib/api'
  import { t } from '../../lib/i18n/index.svelte'
  import { duration, weekdays } from '../../lib/format'
  import { exchangeToday } from '../../lib/exchange'
  import type { ChildState, Command } from '../../lib/protocol'
  import Mascot from './theme/Mascot.svelte'

  const s = $derived(app.state as ChildState)
  const c = $derived(s.child!)
  const rules = $derived(s.settings.exchange)
  const day = $derived(exchangeToday(s, clock.now))

  let chosen = $state(1)
  const points = $derived(Math.min(Math.max(chosen, 1), Math.max(c.balance, 1)))
  /** The request the child is confirming. A repeat sends the same one, so it can never count twice. */
  let asking = $state<{ key: string; cmd: Extract<Command, { type: 'exchange' }> } | null>(null)
  let busy = $state(false)
  let done = $state<number | null>(null)
  let problem = $state<string | null>(null)

  function ask() {
    problem = null
    done = null
    asking = { key: uuid(), cmd: { type: 'exchange', points, minutesPerPoint: rules.minutesPerPoint } }
  }

  async function confirm() {
    if (!asking || busy) return
    busy = true
    problem = null
    try {
      const r = await command(asking.cmd, asking.key)
      done = Number(r.minutes)
      asking = null
      chosen = 1
    } catch (e) {
      const code = e instanceof ApiError ? e.code : ''
      if (['exchangeOff', 'exchangeDay', 'exchangeChanged', 'notEnoughPoints'].includes(code)) {
        asking = null
        problem = code === 'notEnoughPoints' ? t('You do not have that many points now.') : t('The exchange rules changed. Look again.')
      } else problem = t('We could not confirm the exchange. Try again: it will not count twice.')
    }
    await refresh()
    busy = false
  }
</script>

{#snippet trouble()}
  {#if problem}<p class="banner" role="alert">{problem}</p>{/if}
{/snippet}

{#if done !== null}
  <section class="card center good" role="status">
    <Mascot mood="happy" size={110} />
    <h2>{t('You got {time}!', { time: duration(done) })}</h2>
    <p>{t('Show your parent and enjoy.')}</p>
    {#if day.open && c.balance > 0}<button onclick={() => (done = null)}>{t('Exchange more')}</button>{/if}
  </section>
{:else if asking}
  {@render trouble()}
  <section class="card center">
    <p class="big">{t('Exchange {p} for {time}?', { p: asking.cmd.points === 1 ? t('1 point') : t('{n} points', { n: asking.cmd.points }), time: duration(asking.cmd.points * asking.cmd.minutesPerPoint) })}</p>
    <button class="primary go" disabled={busy} onclick={confirm}>{t('Yes, exchange')}</button>
    <button disabled={busy} onclick={() => ((asking = null), (problem = null))}>{t('No, go back')}</button>
  </section>
{:else}
  {@render trouble()}
  <section class="card center">
    <p class="have"><span class="star">★</span> <strong class="num">{c.balance}</strong> {c.balance === 1 ? t('point') : t('points')}</p>
    <p>{t('Each point is worth {time}.', { time: duration(rules.minutesPerPoint) })}</p>
    {#if day.open && c.balance > 0}
      <div class="pick">
        <button aria-label={t('One less')} disabled={points <= 1} onclick={() => (chosen = points - 1)}>−</button>
        <strong class="num" aria-live="polite">{points}</strong>
        <button aria-label={t('One more')} disabled={points >= c.balance} onclick={() => (chosen = points + 1)}>＋</button>
      </div>
      <p class="worth">= {duration(points * rules.minutesPerPoint)}</p>
      <p class="muted">{t('You will keep {n} points.', { n: c.balance - points })}</p>
      <button class="primary go" disabled={!app.online} onclick={ask}>🎁 {t('Exchange')}</button>
      {#if points < c.balance}<button class="link" onclick={() => (chosen = c.balance)}>{t('Choose all')}</button>{/if}
    {:else if !rules.enabled}
      <p>{t('Exchanging is off right now.')}</p>
    {:else if !day.open}
      <p>{t('You can exchange on: {days}.', { days: weekdays(rules.days) })}</p>
    {:else}
      <p>{t('You need at least 1 point to exchange.')}</p>
    {/if}
  </section>
{/if}

{#if day.minutes > 0}
  <p class="card">⏱️ {t('Exchanged today: {time}', { time: duration(day.minutes) })}</p>
{/if}

<style>
  .center {
    text-align: center;
  }
  .center p {
    margin: 0.3rem 0;
  }
  .good {
    background: var(--green-bg);
  }
  .have {
    font-size: 1.3rem;
  }
  .big {
    font-size: 1.5rem;
    font-weight: 700;
  }
  .pick {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1.2rem;
    margin: 0.8rem 0 0;
  }
  .pick strong {
    font-size: 3.6rem;
    line-height: 1.1;
    min-width: 2.2ch;
  }
  .pick button {
    width: 64px;
    height: 64px;
    font-size: 1.8rem;
    border-radius: 50%;
  }
  .worth {
    font-size: 1.7rem;
    font-weight: 700;
  }
  .go {
    width: 100%;
    min-height: 64px;
    font-size: 1.3rem;
    margin: 0.7rem 0;
  }
</style>
