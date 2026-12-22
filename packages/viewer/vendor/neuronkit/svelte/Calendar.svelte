<script>
  // <Calendar bind:value /> — ISO date. range: <Calendar range bind:from bind:to />
  import { nk } from "./nk.js";
  let { value = $bindable(""), from = $bindable(""), to = $bindable(""), range = false, min, max, weekStart, onchange } = $props();
  let el = $state();
  $effect(() => { el?.nkSet?.(range ? { from, to } : value); });
  const got = (v, e) => { if (range) { from = e.detail.from; to = e.detail.to; onchange?.({ from, to }); } else { value = v; onchange?.(v); } };
</script>
<div bind:this={el} class="nk-calendar" data-mode={range ? "range" : undefined} data-value={value} data-from={from} data-to={to} data-min={min} data-max={max} data-week-start={weekStart} use:nk={{ onchange: got }}></div>
