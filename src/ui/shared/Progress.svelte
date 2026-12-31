<script lang="ts">
  import { get } from '../../lib/api'
  import Loading from './Loading.svelte'
  import { app } from '../../lib/store.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import { clock as fmt, dayLabel, dayShort } from '../../lib/format'
  import { weekComparison } from '../../domain/stats'
  import type { StatsResponse } from '../../lib/protocol'

  let { childId, forChild }: { childId: string; forChild: boolean } = $props()

  let data = $state<StatsResponse | null>(null)
  let failed = $state(false)

  $effect(() => {
    void app.state?.version
    void childId
    get<StatsResponse>(`/api/stats?child=${encodeURIComponent(childId)}`)
      .then((d) => {
        data = d
        failed = false
      })
      .catch(() => (failed = true))
  })

  const st = $derived(data?.stats)
  const week = $derived(st ? weekComparison(st.days) : null)
  const last7 = $derived(st ? st.days.slice(-7) : [])
  const pct = (num: number, den: number) => (den === 0 ? null : Math.round((num / den) * 100))
</script>

{#snippet none(text: string)}<span aria-hidden="true">–</span><span class="sr-only">{text}</span>{/snippet}

{#if failed}<p class="banner small">{t('Could not load the progress.')}</p>{/if}
{#if st && week}
  <section class="card">
    <h2>{t('Last 7 days')}</h2>
    {#if week.thisWeek.den === 0}
      <p class="muted">{t('Not enough tasks yet to compare.')}</p>
    {:else if week.lastWeek.den === 0}
      <p>{t('This week you finished {a} of {b} on time.', { a: week.thisWeek.num, b: week.thisWeek.den })}</p>
    {:else}
      <p>{t('This week you finished {a} of {b} on time. The week before it was {c} of {d}.', { a: week.thisWeek.num, b: week.thisWeek.den, c: week.lastWeek.num, d: week.lastWeek.den })}</p>
    {/if}
    <div class="bars" role="list">
      {#each last7 as d (d.date)}
        <div class="day" role="listitem" aria-label={d.onTime.den === 0 ? t('{day}: no tasks', { day: dayLabel(d.date) }) : t('{day}: {a} of {b} on time', { day: dayLabel(d.date), a: d.onTime.num, b: d.onTime.den })}>
          <div class="col">
            {#if d.onTime.den === 0}
              <span class="empty" aria-hidden="true">○</span>
            {:else}
              <span class="fill" style="height: {Math.max(8, (d.onTime.num / d.onTime.den) * 100)}%"></span>
            {/if}
          </div>
          <span class="small num">{d.onTime.den === 0 ? '–' : `${d.onTime.num}/${d.onTime.den}`}</span>
          <span class="small muted date">{dayShort(d.date)[0]}<br />{dayShort(d.date)[1]}</span>
        </div>
      {/each}
    </div>
    <p class="small muted">○ {t('day without tasks')}</p>
  </section>

  {#if !forChild}
    <section class="card">
      <h2>{t('Indicators (last 14 days)')}</h2>
      <table>
        <tbody>
          <tr><th>{t('Approval')}</th><td class="n">{st.approval.den ? `${st.approval.num}/${st.approval.den} (${pct(st.approval.num, st.approval.den)}%)` : t('No data')}</td></tr>
          <tr><th>{t('On time')}</th><td class="n">{st.punctuality.den ? `${st.punctuality.num}/${st.punctuality.den} (${pct(st.punctuality.num, st.punctuality.den)}%)` : t('No data')}</td></tr>
          <tr><th>{t('Neutral decisions')}</th><td class="n">{st.neutral}</td></tr>
          <tr><th>{t('Days in a row')}</th><td class="n">{st.streak}</td></tr>
        </tbody>
      </table>
      <p class="small muted">{t('Approving a late task counts as approved, and still as late for punctuality.')}</p>
    </section>
    <section class="card">
      <h2>{t('By task')}</h2>
      <table>
        <thead><tr><th>{t('Task')}</th><th class="n">{t('Average time')}</th><th class="n">{t('Late')}</th><th class="n">{t('Average lateness')}</th></tr></thead>
        <tbody>
          {#each st.perTemplate as p (p.key)}
            <tr><td>{p.name}</td><td class="n">{fmt(p.avgMs)} <span class="muted small">(n={p.n})</span></td><td class="n">{p.lateCount}/{p.n}</td><td class="n">{p.avgLateMs === null ? '–' : fmt(p.avgLateMs)}</td></tr>
          {:else}
            <tr><td colspan="4" class="muted">{t('No data')}</td></tr>
          {/each}
        </tbody>
      </table>
    </section>
    <section class="card">
      <h2>{t('Day by day')}</h2>
      <table>
        <thead><tr><th>{t('Day')}</th><th class="n">{t('On time')}</th><th class="n">{t('Approved')}</th><th class="n">{t('Balance at end of day')}</th></tr></thead>
        <tbody>
          {#each [...st.days].reverse() as d (d.date)}
            <tr>
              <td>{dayLabel(d.date)}</td>
              <td class="n">{#if d.onTime.den}{d.onTime.num}/{d.onTime.den}{:else}{@render none(t('No data'))}{/if}</td>
              <td class="n">{#if d.approved.den}{d.approved.num}/{d.approved.den}{:else}{@render none(t('No data'))}{/if}</td>
              <td class="n">{#if d.balance === null}{@render none(t('no movement'))}{:else}{d.balance}{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>
  {/if}
{:else if !failed}
  <Loading />
{/if}

<style>
  .bars {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 0.4rem;
    align-items: end;
    margin: 0.75rem 0;
  }
  .day {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.2rem;
  }
  .date {
    text-align: center;
    line-height: 1.2;
  }
  .col {
    height: 110px;
    width: 100%;
    max-width: 44px;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    background: var(--bg);
    border-radius: 8px;
    border: 1px solid var(--line);
  }
  .fill {
    width: 100%;
    background: var(--brand);
    border-radius: 7px;
  }
  .empty {
    color: var(--muted);
    margin-bottom: 40px;
  }
</style>
