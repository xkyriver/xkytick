<script lang="ts">
  // While something loads: a spinner, and words that change if it takes a
  // while. Screen readers hear the first alone, once. Only for reading data:
  // never while it is saved or erased, nor in place of an error.
  import { another, waitingWords } from '../../lib/waiting'

  const EVERY_MS = 1500
  const words = $derived(waitingWords())
  let index = $state(0)

  $effect(() => {
    const timer = setInterval(() => (index = another(index, words.length)), EVERY_MS)
    return () => clearInterval(timer)
  })
</script>

<div class="loading muted">
  <span class="spin" aria-hidden="true"></span>
  <span class="sr-only" role="status">{words[0]}</span>
  {#key index}<span class="word" aria-hidden="true">{words[index]}</span>{/key}
</div>

<style>
  .loading {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin: 1rem 0;
  }
  .spin {
    flex: none;
    width: 1rem;
    height: 1rem;
    border: 2px solid currentColor;
    border-right-color: transparent;
    border-radius: 50%;
    animation: spin 0.9s linear infinite;
  }
  .word {
    animation: appear 0.3s ease;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
  /* app.css stops every animation then; this one goes on, slowly, to show the app is alive. */
  @media (prefers-reduced-motion: reduce) {
    .spin {
      animation: spin 4s linear infinite !important;
    }
  }
</style>
