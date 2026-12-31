<script lang="ts">
  import { app } from '../../../lib/store.svelte'
  import { t } from '../../../lib/i18n/index.svelte'
  import { clock } from '../../../lib/clock.svelte'
  import { clock as fmt } from '../../../lib/format'
  import { qrSvg } from '../../../lib/qr'
  import type { ParentState } from '../../../lib/protocol'
  import { GUARDIAN_IDS, type GuardianId } from '../../../lib/guardians'
  import { act } from '../act.svelte'
  import Guardian from '../../shared/Guardian.svelte'
  import GuardianPicker from './GuardianPicker.svelte'

  const s = $derived(app.state as ParentState)
  const childName = (id: string | null) => s.children.find((c) => c.id === id)?.nickname ?? ''

  // Children
  let newChild = $state<{ guardian: GuardianId | null; opening: number } | null>(null)
  let editChild = $state<{ id: string; guardian: GuardianId | null } | null>(null)
  const taken = (except?: string) => s.children.filter((c) => c.id !== except).map((c) => c.guardian)

  // Erasing a child, history and all
  let erasing = $state<{ id: string; typed: string; busy: boolean } | null>(null)
  const word = $derived(t('ERASE'))
  async function erase(e: Event) {
    e.preventDefault()
    if (!erasing || erasing.busy) return
    erasing.busy = true
    const { id } = erasing
    const r = await act({ type: 'eraseChild', childId: id }, t('Everything about this child was erased.'))
    if (r) {
      erasing = null
      if (invite?.childId === id) invite = null
    } else if (erasing) erasing.busy = false
  }

  // Pairing
  let invite = $state<{ childId: string; code: string; expiresAt: number } | null>(null)
  const left = $derived(invite ? Math.max(0, invite.expiresAt - clock.now) : 0)
  async function pairFor(childId: string) {
    const r = await act({ type: 'createInvite', childId })
    if (r) invite = { childId, code: String(r.code), expiresAt: Number(r.expiresAt) }
  }
  // The code is spent as soon as a device uses it: the panel gives way to the confirmation above.
  $effect(() => {
    if (invite && left > 2000 && !s.invites.some((i) => i.childId === invite!.childId)) invite = null
  })
  const pairLink = $derived(invite ? `${location.origin}/app/#/start?code=${invite.code}` : '')
</script>

<section class="card" aria-labelledby="kids-h">
  <div class="spread"><h2 id="kids-h">{t('Children')}</h2><button disabled={s.children.length >= GUARDIAN_IDS.length} onclick={() => ((newChild = { guardian: null, opening: 0 }), (editChild = null), (erasing = null))}>＋ {t('Add child')}</button></div>
  <p class="small muted">{t('Each child goes by one of our guardians. No name, email or birth date is ever asked for or kept.')}</p>
  {#each s.children as c (c.id)}
    <div class="spread item">
      <span><Guardian id={c.guardian} size="2.75rem" round /> <strong>{c.nickname}</strong> <span class="muted small"><span class="star">★</span> {c.balance}</span></span>
      <span class="row">
        <button class="primary" onclick={() => pairFor(c.id)}>{t('Pair a device')}</button>
        <button onclick={() => ((editChild = { id: c.id, guardian: c.guardian }), (newChild = null), (erasing = null))}>{t('Change guardian')}</button>
        {#if s.settings.policy.mode === 'manual'}<button onclick={() => act({ type: 'resetNow', childId: c.id }, t('Balance reset.'))}>{t('Reset balance now')}</button>{/if}
        <button class="link" onclick={() => ((erasing = { id: c.id, typed: '', busy: false }), (newChild = null), (editChild = null))}>{t('Erase…')}</button>
      </span>
    </div>
    {#if erasing?.id === c.id}
      <form class="card stack" aria-labelledby="erase-child-h" onsubmit={erase}>
        <h3 id="erase-child-h">{t('Erase {name}?', { name: c.nickname })}</h3>
        <p>{t('This erases the profile, tasks, points and history of this child, and their devices stop working with the family. The library and the other children stay. It cannot be undone.')}</p>
        <p class="small"><a href="#/settings/data">{t('Export the family data first')}</a></p>
        <label for="erase-child-word">{t('To confirm, write {word}', { word })}</label>
        <input id="erase-child-word" bind:value={erasing.typed} autocomplete="off" autocapitalize="characters" spellcheck="false" />
        <div class="row">
          <button class="danger" type="submit" disabled={erasing.busy || erasing.typed.trim().toUpperCase() !== word}>{t('Erase this child')}</button>
          <button type="button" onclick={() => (erasing = null)}>{t('Cancel')}</button>
        </div>
      </form>
    {/if}
  {/each}
  {#if newChild}
    <div class="card">
      <h3>{t('Choose the guardian together')}</h3>
      <GuardianPicker bind:value={newChild.guardian} taken={taken()} />
      <label for="nc-o">{t('Starting points')}</label>
      <input id="nc-o" type="number" step="1" bind:value={newChild.opening} />
      <div class="row" style="margin-top: 0.5rem">
        <button class="primary" disabled={!newChild.guardian} onclick={async () => { const r = await act({ type: 'createChild', guardian: newChild!.guardian!, opening: Math.round(Number(newChild!.opening)) }, t('Profile created.')); if (r) newChild = null }}>{t('Create')}</button>
        <button onclick={() => (newChild = null)}>{t('Cancel')}</button>
      </div>
    </div>
  {/if}
  {#if editChild}
    <div class="card">
      <h3>{t('Change guardian')}</h3>
      <GuardianPicker bind:value={editChild.guardian} taken={taken(editChild.id)} />
      <div class="row" style="margin-top: 0.5rem">
        <button class="primary" onclick={async () => { const r = await act({ type: 'updateChild', childId: editChild!.id, guardian: editChild!.guardian! }, t('Saved.')); if (r) editChild = null }}>{t('Save')}</button>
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

<style>
  .item {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--line);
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
</style>
