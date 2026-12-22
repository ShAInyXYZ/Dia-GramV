<script>
  // <Hold ms={1200} tone="crit" action="purge-cache" onconfirm={(action) => …}>Hold to purge cache</Hold>
  // Held by pointer, Space or Enter while the fill sweeps the face; let go early
  // and it recedes. onconfirm runs once per full hold.
  import { nk } from "./nk.js";
  let { ms, tone, action, variant = "", disabled = false, children, onconfirm } = $props();
</script>
<button class="nk-button nk-hold{variant ? ` is-${variant}` : ''}" type="button" data-hold={ms} data-tone={tone} data-action={action} {disabled} use:nk={{ onconfirm: (a) => onconfirm?.(a) }}>{@render children?.()}</button>
