<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte'
  import Feedback from './Feedback.svelte'
  import RoutineBoards from './RoutineBoards.svelte'
  import TaskBoards from './TaskBoards.svelte'
</script>

<h1>{t('Library')}</h1>
<p class="small muted">{t('Today shows only what is in use. What you set aside keeps your changes and stays here.')}</p>
<!-- In sight wherever the parent is on the lists, without moving them. -->
<div class="told"><Feedback /></div>
<TaskBoards />
<RoutineBoards />

<style>
  .told {
    position: fixed;
    z-index: 5;
    inset: auto 0.75rem calc(0.5rem + env(safe-area-inset-bottom));
    max-width: 34rem;
    margin-inline: auto;
  }
  .told :global(.banner) {
    margin: 0;
    box-shadow: 0 4px 16px rgb(0 0 0 / 25%);
  }
</style>
