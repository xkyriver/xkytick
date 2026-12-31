<script lang="ts">
  // Who the child's guardian is, and the story they all come from.
  import { i18n, t } from '../../lib/i18n/index.svelte'
  import { GUARDIANS, GUARDIAN_IDS, LEGEND, type GuardianId } from '../../lib/guardians'
  import Guardian from '../shared/Guardian.svelte'

  let { id }: { id: GuardianId } = $props()
  const g = $derived(GUARDIANS[id])
  const text = $derived(g.text[i18n.lang])
</script>

<section class="card who">
  <Guardian {id} size="min(15rem, 70vw)" />
  <h2>{g.name}</h2>
  <p class="title">{text.title}</p>
  <p class="gift"><span aria-hidden="true">{g.sign}</span> {text.gift}</p>
  <p class="story">{text.story}</p>
</section>
<section class="card">
  <h2>{t('The Guardians of the Hours')}</h2>
  <p>{LEGEND[i18n.lang]}</p>
  <ul>
    {#each GUARDIAN_IDS as x (x)}<li><Guardian id={x} size="100%" /><span>{GUARDIANS[x].name}</span></li>{/each}
  </ul>
</section>

<style>
  section {
    margin-bottom: 0.6rem;
  }
  .who {
    text-align: center;
  }
  h2 {
    margin: 0.5rem 0 0;
  }
  p {
    margin: 0.2rem 0 0;
  }
  .title {
    font-weight: 600;
  }
  .gift {
    display: inline-block;
    margin: 0.5rem 0;
    padding: 0.2rem 0.8rem;
    border-radius: 999px;
    background: var(--bg);
    border: 1px solid var(--line);
    font-weight: 700;
  }
  .story {
    font-size: 1.1rem;
    text-align: left;
  }
  ul {
    list-style: none;
    margin: 0.7rem 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.5rem;
    text-align: center;
    font-size: 0.88rem;
    font-weight: 600;
  }
  li :global(.guardian) {
    aspect-ratio: 1;
    height: auto !important;
  }
</style>
