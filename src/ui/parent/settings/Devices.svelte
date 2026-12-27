<script lang="ts">
  import { app, signOut, signOutProblem } from '../../../lib/store.svelte'
  import { t } from '../../../lib/i18n/index.svelte'
  import { dateTime } from '../../../lib/format'
  import type { ParentState } from '../../../lib/protocol'
  import { act, feedback } from '../act.svelte'

  const s = $derived(app.state as ParentState)
  const childName = (id: string | null) => s.children.find((c) => c.id === id)?.nickname ?? ''

  // Signing out this device: a refusal (a tap still to send, no connection) is shown, nothing changes.
  async function leave() {
    const problem = signOutProblem(await signOut())
    if (problem) {
      feedback.message = problem
      feedback.kind = 'error'
    }
  }
</script>

<section class="card" aria-labelledby="dev-h">
  <h2 id="dev-h">{t('Devices')}</h2>
  <ul class="devices">
    {#each s.devices.filter((d) => d.confirmed) as d (d.id)}
      <li class="item">
        <div class="spread">
          <strong>{d.label}</strong>
          {#if d.current}<span class="badge ok">{t('this one')}</span>{/if}
        </div>
        <p class="small muted">
          {d.role === 'parent' ? t('Parent') : t('Child: {name}', { name: childName(d.childId) })} · {d.lang}{d.online ? ` · ${t('online')}` : ''}<br />
          {d.push === 'on' ? t('push on') : d.push === 'gone' ? t('push expired') : t('push off')}{d.soundTestedAt ? ` · ♪ ${t('tested')}` : ''}<br />
          {t('Last seen')}: {d.lastSeenAt ? dateTime(d.lastSeenAt, s.settings.zone) : '–'}
        </p>
        <div class="spread">
          <label class="opt"><input type="checkbox" checked={d.alerts} onchange={(e) => act({ type: 'setDeviceAlerts', deviceId: d.id, alerts: (e.currentTarget as HTMLInputElement).checked })} /> {t('receives alerts')}</label>
          <button class="danger" onclick={() => (d.current ? leave() : act({ type: 'revokeDevice', deviceId: d.id }, t('Access removed.')))}>{d.current ? t('Sign out') : t('Remove access')}</button>
        </div>
      </li>
    {/each}
  </ul>
</section>

<style>
  .item {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--line);
  }
  .devices {
    list-style: none;
    margin: 0;
    padding: 0;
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
