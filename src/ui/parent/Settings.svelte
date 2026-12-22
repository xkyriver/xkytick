<script lang="ts">
  import { applyUpdate, update } from '../../lib/update.svelte'
  import { app, refresh, signOut, signOutProblem } from '../../lib/store.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import { clock } from '../../lib/clock.svelte'
  import { clock as fmt, dateTime } from '../../lib/format'
  import { ApiError, get, post } from '../../lib/api'
  import { qrSvg } from '../../lib/qr'
  import type { ParentState, ResetMode } from '../../lib/protocol'
  import { act, feedback } from './act.svelte'
  import Feedback from './Feedback.svelte'
  import AlertsSetup from '../shared/AlertsSetup.svelte'

  // Signing out this device: a refusal (a tap still to send, no connection) is shown, nothing changes.
  async function leave() {
    const problem = signOutProblem(await signOut())
    if (problem) {
      feedback.message = problem
      feedback.kind = 'error'
    }
  }

  const s = $derived(app.state as ParentState)
  const childName = (id: string | null) => s.children.find((c) => c.id === id)?.nickname ?? ''

  // Children
  let newChild = $state<{ nickname: string; avatar: string; opening: number } | null>(null)
  let editChild = $state<{ id: string; nickname: string; avatar: string } | null>(null)

  // Pairing
  let invite = $state<{ childId: string; code: string; expiresAt: number } | null>(null)
  const left = $derived(invite ? Math.max(0, invite.expiresAt - clock.now) : 0)
  async function pairFor(childId: string) {
    const r = await act({ type: 'createInvite', childId })
    if (r) invite = { childId, code: String(r.code), expiresAt: Number(r.expiresAt) }
  }
  const pairLink = $derived(invite ? `${location.origin}/#/start?code=${invite.code}` : '')

  // Policy
  let mode = $state<ResetMode>('permanent')
  let base = $state(0)
  let weekStart = $state(1)
  $effect(() => {
    mode = s.settings.policy.mode
    base = s.settings.policy.base
    weekStart = s.settings.policy.weekStart
  })
  let zone = $state('')
  $effect(() => {
    zone = s.settings.zone
  })
  const zones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : ['Europe/Lisbon']

  let restoreMsg = $state<string | null>(null)
  async function restore(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0]
    if (!file) return
    try {
      await post('/api/import', JSON.parse(await file.text()))
      restoreMsg = t('Copy restored. Pair the devices again.')
      await refresh()
    } catch (err) {
      const code = err instanceof ApiError ? err.code : ''
      restoreMsg =
        code === 'notEmpty'
          ? t('Restoring only works on an installation without profiles.')
          : code === 'tooLarge'
            ? t('This file is larger than the 16 MB that can be restored.')
            : code === 'importNewer'
              ? t('This copy comes from a newer version of XkyTick. Update this installation first.')
              : t('This file is not a valid XkyTick copy, or its balances do not match. Nothing was restored.')
    }
  }

  let verify = $state<string | null>(null)
  async function checkLedger() {
    const r = await get<{ childId: string; ok: boolean }[]>('/api/verify')
    verify = r.every((x) => x.ok) ? t('All balances match the sum of their movements.') : t('A balance does not match. Keep the export and report it.')
  }

  const pending = $derived(s.devices.filter((d) => d.role === 'child' && !d.confirmed))
  const modes = $derived<[ResetMode, string][]>([
    ['permanent', t('Keep accumulating (never reset)')],
    ['manual', t('Reset only when I choose')],
    ['daily', t('Reset every day at midnight')],
    ['weekly', t('Reset every week')],
    ['monthly', t('Reset on the 1st of each month')],
  ])
</script>

<h1>{t('Settings')}</h1>
<Feedback />

<div class="layout">
  <div>
    <section class="card" aria-labelledby="kids-h">
      <div class="spread"><h2 id="kids-h">{t('Children')}</h2><button onclick={() => (newChild = { nickname: '', avatar: '🙂', opening: 0 })}>＋ {t('Add child')}</button></div>
      <p class="small muted">{t('Use a nickname. No email, birth date or other personal data is needed.')}</p>
      {#each s.children as c (c.id)}
        <div class="spread item">
          <span>{c.avatar} <strong>{c.nickname}</strong> <span class="muted small">★ {c.balance}</span></span>
          <span class="row">
            <button class="primary" onclick={() => pairFor(c.id)}>{t('Pair a device')}</button>
            <button onclick={() => (editChild = { id: c.id, nickname: c.nickname, avatar: c.avatar })}>{t('Edit')}</button>
            {#if s.settings.policy.mode === 'manual'}<button onclick={() => act({ type: 'resetNow', childId: c.id }, t('Balance reset.'))}>{t('Reset balance now')}</button>{/if}
          </span>
        </div>
      {/each}
      {#if newChild}
        <div class="card">
          <div class="field-row">
            <div style="flex: 0 0 5rem"><label for="nc-a">{t('Avatar')}</label><input id="nc-a" bind:value={newChild.avatar} maxlength="8" /></div>
            <div><label for="nc-n">{t('Nickname')}</label><input id="nc-n" bind:value={newChild.nickname} maxlength="30" /></div>
          </div>
          <label for="nc-o">{t('Starting points')}</label>
          <input id="nc-o" type="number" step="1" bind:value={newChild.opening} />
          <div class="row" style="margin-top: 0.5rem">
            <button class="primary" disabled={!newChild.nickname.trim()} onclick={async () => { const r = await act({ type: 'createChild', nickname: newChild!.nickname, avatar: newChild!.avatar, opening: Math.round(Number(newChild!.opening)) }, t('Profile created.')); if (r) newChild = null }}>{t('Create')}</button>
            <button onclick={() => (newChild = null)}>{t('Cancel')}</button>
          </div>
        </div>
      {/if}
      {#if editChild}
        <div class="card">
          <div class="field-row">
            <div style="flex: 0 0 5rem"><label for="ec-a">{t('Avatar')}</label><input id="ec-a" bind:value={editChild.avatar} maxlength="8" /></div>
            <div><label for="ec-n">{t('Nickname')}</label><input id="ec-n" bind:value={editChild.nickname} maxlength="30" /></div>
          </div>
          <div class="row" style="margin-top: 0.5rem">
            <button class="primary" onclick={async () => { const r = await act({ type: 'updateChild', childId: editChild!.id, nickname: editChild!.nickname, avatar: editChild!.avatar }, t('Saved.')); if (r) editChild = null }}>{t('Save')}</button>
            <button onclick={() => (editChild = null)}>{t('Cancel')}</button>
          </div>
        </div>
      {/if}
    </section>

    {#if invite}
      <section class="card pair" aria-labelledby="pair-h">
        <h2 id="pair-h">{t('Pair the device of {name}', { name: childName(invite.childId) })}</h2>
        {#if left > 0}
          <ol class="small">
            <li>{t('On the child’s phone, install XkyTick on the Home Screen and open it from the icon.')}</li>
            <li>{t('Choose “Pair this device” and scan this code, or type it.')}</li>
            <li>{t('Confirm the device here when it appears.')}</li>
          </ol>
          <div class="qr" aria-hidden="true">{@html qrSvg(pairLink)}</div>
          <p class="code num" aria-label={t('Code')}>{invite.code.slice(0, 4)} {invite.code.slice(4)}</p>
          <p class="small muted">{t('Valid for {t}, once only.', { t: fmt(left) })}</p>
        {:else}
          <p>{t('The code expired.')} <button onclick={() => pairFor(invite!.childId)}>{t('New code')}</button></p>
        {/if}
        <button class="link" onclick={() => { const i = s.invites.find((x) => x.childId === invite?.childId); if (i) void act({ type: 'cancelInvite', inviteId: i.id }); invite = null }}>{t('Close')}</button>
      </section>
    {/if}

    {#each pending as d (d.id)}
      <section class="card banner">
        <p>{t('Device “{label}” wants to be paired with {name} ({when}).', { label: d.label, name: childName(d.childId), when: dateTime(d.createdAt, s.settings.zone) })}</p>
        <div class="row">
          <button class="primary" onclick={async () => { await act({ type: 'confirmDevice', deviceId: d.id }, t('Device confirmed.')); invite = null }}>{t('Confirm')}</button>
          <button class="danger" onclick={() => act({ type: 'revokeDevice', deviceId: d.id })}>{t('Refuse')}</button>
        </div>
      </section>
    {/each}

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
  </div>

  <div>
    <AlertsSetup />

    <section class="card" aria-labelledby="pol-h">
      <h2 id="pol-h">{t('Points over time')}</h2>
      {#each modes as [m, label] (m)}
        <label class="opt"><input type="radio" name="mode" checked={mode === m} onchange={() => (mode = m)} /> {label}</label>
      {/each}
      {#if mode !== 'permanent'}
        <label for="pol-base">{t('Points after each reset')}</label>
        <input id="pol-base" type="number" step="1" bind:value={base} />
      {/if}
      {#if mode === 'weekly'}
        <label for="pol-ws">{t('Week starts on')}</label>
        <select id="pol-ws" bind:value={weekStart}>
          {#each [1, 2, 3, 4, 5, 6, 7] as d (d)}<option value={d}>{new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(2026, 11, 20 + d))}</option>{/each}
        </select>
      {/if}
      <p class="small muted">{t('A reset never deletes the past. It only affects future boundaries.')}</p>
      <button class="primary" onclick={() => act({ type: 'setPolicy', mode, base: Math.round(Number(base)), weekStart: Number(weekStart) }, t('Saved.'))}>{t('Save')}</button>
    </section>

    <section class="card" aria-labelledby="rem-h">
      <h2 id="rem-h">{t('Reminders for the child')}</h2>
      <label class="opt"><input type="checkbox" checked={s.settings.warn120} onchange={(e) => act({ type: 'setSettings', warn120: (e.currentTarget as HTMLInputElement).checked })} /> {t('2 minutes left')}</label>
      <label class="opt"><input type="checkbox" checked={s.settings.warn30} onchange={(e) => act({ type: 'setSettings', warn30: (e.currentTarget as HTMLInputElement).checked })} /> {t('30 seconds left')}</label>
      <p class="small muted">{t('Only reminders shorter than the task are sent. Start and end are always sent.')}</p>
      <label for="zone">{t('Family time zone')}</label>
      <select id="zone" bind:value={zone} onchange={() => act({ type: 'setSettings', zone }, t('Saved.'))}>
        {#each zones as z (z)}<option value={z}>{z}</option>{/each}
      </select>
    </section>

    <section class="card" aria-labelledby="data-h">
      <h2 id="data-h">{t('Data')}</h2>
      <div class="row">
        <a class="button" href="/api/export" download="xkytick-export.json">{t('Export the family data')}</a>
        <button onclick={checkLedger}>{t('Check balances')}</button>
      </div>
      {#if verify}<p class="small" role="status">{verify}</p>{/if}
      <p class="small muted">{t('The export has no sessions, devices or alert subscriptions.')}</p>
      {#if s.children.length === 0}
        <label for="restore">{t('Restore a copy into this empty installation')}</label>
        <input id="restore" type="file" accept="application/json,.json" onchange={restore} />
      {/if}
      {#if restoreMsg}<p class="small" role="status">{restoreMsg}</p>{/if}
      <p class="small muted">XkyTick {__APP_VERSION__} ({__APP_BUILD__})</p>
      {#if update.ready}<button onclick={applyUpdate}>{t('Update')}</button>{/if}
    </section>
  </div>
</div>

<style>
  .layout {
    display: grid;
    gap: 1rem;
  }
  @media (min-width: 900px) {
    .layout {
      grid-template-columns: 1.2fr 1fr;
    }
  }
  .item {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--line);
  }
  .devices {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .pair {
    text-align: center;
  }
  .pair ol {
    text-align: left;
  }
  .qr {
    width: min(260px, 70vw);
    margin: 0 auto;
    background: #fff;
    padding: 8px;
    border-radius: 12px;
  }
  .code {
    font-size: 2.2rem;
    letter-spacing: 0.15em;
    font-weight: 700;
    margin: 0.5rem 0 0;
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
