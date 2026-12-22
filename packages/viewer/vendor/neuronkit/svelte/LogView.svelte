<script>
  // <LogView lines={lines} label="ledger-api" /> — lines are strings ("2026-09-28T12:38:12Z ERROR …")
  // or { t, level, text }. Push onto the array and only the new lines are added;
  // replace it with a shorter one and the view starts over. Filter, levels and
  // follow-the-tail come from neuronkit.js, the same as on a plain page.
  import { nk } from "./nk.js";
  import { log } from "../js/neuronkit.js";
  let { lines = [], label = "Log", height, max } = $props();
  let el = $state();
  let sent = 0;
  $effect(() => {
    const n = lines.length, fresh = lines.slice(Math.min(sent, n));
    if (!el?.nkSet) return;
    if (n < sent) el.nkSet([...lines]); else if (fresh.length) log(el, fresh);
    sent = n;
  });
</script>
<div bind:this={el} class="nk-log" aria-label={label} data-max={max} style:--log-h={height ? `${height}px` : undefined} use:nk></div>
