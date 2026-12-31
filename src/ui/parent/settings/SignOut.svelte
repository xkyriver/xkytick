<script lang="ts">
  // At the end of the settings: leaving this device, for example to use another
  // Google account. What stops it is said here, where the button is.
  import { signOut, signOutProblem } from '../../../lib/store.svelte'
  import { t } from '../../../lib/i18n/index.svelte'

  let busy = $state(false)
  let problem = $state<string | null>(null)

  async function leave() {
    busy = true
    problem = signOutProblem(await signOut())
    busy = false
  }
</script>

{#if problem}<p class="banner small" role="alert">{problem}</p>{/if}
<div class="leave">
  <p class="small muted" id="leave-what">{t('To use another account. The family stays as it is; this device stops getting alerts.')}</p>
  <button class="danger" disabled={busy} onclick={leave} aria-describedby="leave-what">{t('Sign out')}</button>
</div>

<style>
  .leave {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    justify-content: space-between;
    padding: 0 0.25rem;
  }
  .leave p {
    margin: 0;
  }
  .leave button {
    flex: none;
  }
</style>
