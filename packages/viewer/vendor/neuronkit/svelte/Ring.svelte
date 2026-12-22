<script>
  // <Ring value={62} label="hero shot v4 rendered" /> — of max (100); unit="GB" prints the
  // amount instead of a percentage. value null is unknown (prints —); left out, it is
  // working and can't say how far. small sits in a line, the reading in its tooltip.
  import { enhance } from "./nk.js";
  let { value, max, unit, tone, small = false, size, label } = $props();
  let el = $state();
  $effect(() => { value; max; unit; small; if (el) enhance(el); });   // the kit prints from the attributes
</script>
<div bind:this={el} class="nk-ring" class:is-sm={small} data-value={value === undefined ? undefined : value ?? ""} data-max={max} data-unit={unit} data-tone={tone} aria-label={label} style:--ring-size={size}></div>
