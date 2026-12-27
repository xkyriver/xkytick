<script lang="ts">
  import { applyUpdate, update } from '../../lib/update.svelte'
  import { fullDate } from '../../lib/format'
  import { i18n, t } from '../../lib/i18n/index.svelte'
  import { NEWS } from '../../lib/news'
</script>

<section class="card" aria-labelledby="ver-h">
  <h2 id="ver-h">{t('Version')}</h2>
  <p>XkyTick {__APP_VERSION__} <span class="small muted">({__APP_BUILD__})</span></p>
  {#if update.ready}<button onclick={applyUpdate}>{t('Update')}</button>{/if}
  <details>
    <summary>{t('What’s new')}</summary>
    {#each NEWS as r (r.version)}
      <h3>{r.version} <span class="small muted">· {fullDate(r.date)}</span></h3>
      <ul>{#each r.news[i18n.lang] as line (line)}<li>{line}</li>{/each}</ul>
    {/each}
  </details>
</section>

<style>
  summary {
    min-height: 44px;
    display: flex;
    align-items: center;
    font-weight: 600;
    cursor: pointer;
  }
  summary::before {
    content: '▸';
    margin-right: 0.5rem;
  }
  details[open] summary::before {
    content: '▾';
  }
  h3 {
    margin: 0.6rem 0 0.2rem;
  }
  ul {
    margin: 0;
    padding-left: 1.2rem;
  }
</style>
