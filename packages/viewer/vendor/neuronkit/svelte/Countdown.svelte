<script>
  // <Countdown to="2026-11-08T12:00Z" warn={600} done="Released" ondone={() => …} />
  // Prints "3 d 02:14:09", warn tone for the last warn seconds; at zero it says done,
  // crit (toneDone="" for crit, or a tone) and ondone runs once. since={date} counts up
  // instead, warn then meaning "after this long". Dates are ISO strings, Dates or ms.
  import { enhance } from "./nk.js";
  let { to, since, warn, done, toneDone, ondone } = $props();
  let el = $state();
  const iso = (d) => (d == null || typeof d === "string" ? d : new Date(d).toISOString());
  $effect(() => { to; since; warn; done; toneDone; if (el) enhance(el); });
  $effect(() => { const node = el, fire = () => ondone?.(); node?.addEventListener("nk:done", fire); return () => node?.removeEventListener("nk:done", fire); });
</script>
<time bind:this={el} class="nk-countdown" datetime={iso(to)} data-since={iso(since)} data-warn={warn} data-done={done} data-tone-done={toneDone}></time>
