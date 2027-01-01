<script lang="ts">
  // The whole list, or only what this device had not seen when the notice
  // opens it (?from= the oldest of those versions).
  import { tick } from 'svelte'
  import { fullDate } from '../../../lib/format'
  import { i18n, t } from '../../../lib/i18n/index.svelte'
  import { NEWS } from '../../../lib/news'
  import { startingAt } from '../../../lib/news-seen'
  import { go, route } from '../../../lib/router.svelte'

  const list = $derived(startingAt(NEWS, route.params.get('from')))

  async function all(e: Event) {
    e.preventDefault()
    go('/settings/news')
    await tick()
    // The link is gone: the list starts again at its top.
    window.scrollTo(0, 0)
    document.getElementById('set-back')?.focus()
  }
</script>

<section class="card" aria-labelledby="news-h">
  <h2 id="news-h">{t('What’s new')}</h2>
  {#each list as r (r.version)}
    <h3>{r.version} <span class="small muted">· {fullDate(r.date)}</span></h3>
    <ul>{#each r.news[i18n.lang] as line (line)}<li>{line}</li>{/each}</ul>
  {/each}
  {#if list.length < NEWS.length}<a class="all" href="#/settings/news" onclick={all}>{t('See all')}</a>{/if}
</section>

<style>
  h3 {
    margin: 0.9rem 0 0.2rem;
  }
  ul {
    margin: 0;
    padding-left: 1.2rem;
  }
  .all {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    margin-top: 0.5rem;
  }
</style>
