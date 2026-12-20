<script lang="ts">
  import { onMount } from 'svelte'
  import { command } from '../../lib/api'
  import { app, refresh } from '../../lib/store.svelte'
  import { t, i18n, setLang } from '../../lib/i18n/index.svelte'
  import { LANGS, type Lang } from '../../lib/protocol'
  import { currentSubscription, disablePush, enablePush, permission, playTune, pushSupport, stopTune, unlockSound } from '../../lib/device'

  let { compact = false }: { compact?: boolean } = $props()

  let support = $state(pushSupport())
  let perm = $state(permission())
  let subscribed = $state(false)
  let busy = $state(false)
  let message = $state<string | null>(null)
  let soundPlaying = $state(false)

  const device = $derived(app.state?.role === 'child' ? app.state.device : app.state?.role === 'parent' ? app.state.devices.find((d) => d.current) : null)

  onMount(async () => {
    subscribed = !!(await currentSubscription())
  })

  async function enable() {
    busy = true
    message = null
    try {
      await enablePush(app.me?.vapidPublicKey ?? '')
      subscribed = true
      perm = permission()
      await refresh()
      message = t('Alerts allowed on this device.')
    } catch (e) {
      perm = permission()
      message = e instanceof Error && e.message === 'denied' ? t('Alerts are blocked. Allow them in the system settings for this app.') : t('Alerts were not turned on.')
    } finally {
      busy = false
    }
  }

  async function disable() {
    busy = true
    try {
      await disablePush()
      subscribed = false
      await refresh()
    } finally {
      busy = false
    }
  }

  async function test() {
    message = null
    try {
      await command({ type: 'testPush' })
      message = t('Test sent. A notification should appear in a few seconds.')
    } catch {
      message = t('Could not send the test. Turn alerts on first.')
    }
  }

  async function testSound() {
    const ok = await unlockSound()
    if (!ok) {
      message = t('Sound is not available here.')
      return
    }
    soundPlaying = playTune(6000)
  }

  async function heard() {
    stopTune()
    soundPlaying = false
    await command({ type: 'soundTested' }).catch(() => undefined)
    await refresh()
  }

  async function changeLang(l: Lang) {
    setLang(l)
    await command({ type: 'setLang', lang: l }).catch(() => undefined)
    await refresh()
  }
</script>

<section class="card stack" aria-labelledby="alerts-h">
  <h2 id="alerts-h">{t('Alerts and sound on this device')}</h2>
  {#if support === 'needs-install'}
    <p class="banner small">{t('On iPhone, alerts only work in the app added to the Home Screen (iOS 16.4 or later). Open XkyTick from its icon.')}</p>
  {:else if support === 'insecure'}
    <p class="banner small">{t('Alerts need a secure (https) address.')}</p>
  {:else if support === 'unsupported'}
    <p class="banner small">{t('This browser does not support alerts. Keep the app open to see changes.')}</p>
  {:else}
    <div class="spread">
      <span>
        {#if subscribed && perm === 'granted'}<span class="badge ok">✓ {t('Alerts allowed')}</span>
        {:else if perm === 'denied'}<span class="badge bad">✕ {t('Alerts blocked')}</span>
        {:else}<span class="badge warn">{t('Alerts off')}</span>{/if}
      </span>
      {#if subscribed && perm === 'granted'}
        <span class="row">
          <button onclick={test}>{t('Test on this device')}</button>
          {#if !compact}<button class="link" onclick={disable} disabled={busy}>{t('Turn off')}</button>{/if}
        </span>
      {:else}
        <button class="primary" onclick={enable} disabled={busy || !app.me?.vapidPublicKey}>{t('Turn on alerts')}</button>
      {/if}
    </div>
    {#if !app.me?.vapidPublicKey}<p class="small muted">{t('Push is not configured on this server yet.')}</p>{/if}
  {/if}
  <div class="spread">
    <span>
      {#if device?.soundTestedAt}<span class="badge ok">♪ {t('Sound tested')}</span>{:else}<span class="badge warn">♪ {t('Sound not tested')}</span>{/if}
    </span>
    {#if soundPlaying}
      <button class="primary" onclick={heard}>{t('I heard it')}</button>
    {:else}
      <button onclick={testSound}>{t('Test sound')}</button>
    {/if}
  </div>
  <p class="small muted">{t('With the screen locked, the phone uses its normal notification sound. Silent mode and Focus can hide it.')}</p>
  {#if message}<p class="small" role="status">{message}</p>{/if}
  <label for="lang">{t('Language on this device')}</label>
  <select id="lang" value={i18n.lang} onchange={(e) => changeLang((e.currentTarget as HTMLSelectElement).value as Lang)}>
    {#each LANGS as l (l)}<option value={l}>{l === 'pt-PT' ? 'Português (Portugal)' : 'English (US)'}</option>{/each}
  </select>
</section>
