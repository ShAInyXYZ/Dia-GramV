<script>
  // <CodeInput bind:value length={6} oncomplete={(code) => …} /> — a one-time code.
  import { nk } from "./nk.js";
  let { value = $bindable(""), length = 6, label = "Verification code", alpha = false, oncomplete } = $props();
  let el = $state();
  $effect(() => { if (el && el.dataset.value !== value) el.nkSet?.(value); });
</script>
<div bind:this={el} class="nk-otp" data-length={length} data-alpha={alpha || undefined} aria-label={label} use:nk={{ onchange: (v) => (value = v), onconfirm: (code) => oncomplete?.(code) }}></div>
