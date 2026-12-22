<script lang="ts">
  // The characters' own place, at the top of the screen. It is part of the page,
  // so no card ever covers them; the ground's colour continues below it.
  import Scene from './Scene.svelte'
  import type { Mood } from './Friend.svelte'
  import type { Theme } from '../../../lib/theme.svelte'

  let { theme, mood = 'hello' }: { theme: Theme; mood?: Mood } = $props()
</script>

<div class="stage" aria-hidden="true"><div class="picture"><Scene {theme} {mood} /></div></div>

<style>
  .stage {
    position: relative;
    z-index: -1;
    max-width: 480px;
    margin: calc(-1 * var(--safe-top)) auto 0;
    overflow: hidden;
  }
  /* The part of the picture with the characters: 240 of its 812 units, and the
     sky goes on under the notch. */
  .stage::before {
    content: '';
    display: block;
    padding-top: calc(64% + var(--safe-top));
  }
  .picture {
    position: absolute;
    inset: auto 0 0;
    margin-bottom: -4%;
    aspect-ratio: 375 / 812;
  }
  @media (min-width: 481px) {
    .stage {
      margin-top: 1rem;
      border-radius: var(--radius);
    }
  }
</style>
