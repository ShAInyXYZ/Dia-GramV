<script>
  // <AvatarUpload bind:value initials="SA" src={photoUrl} maxBytes={2 * 1024 * 1024} label="Profile picture" />
  // value is the File chosen or dropped, null when removed; src is the picture it starts
  // with. A file over maxBytes says so and changes nothing.
  import { nk } from "./nk.js";
  let { value = $bindable(null), initials = "", src, maxBytes, label, accept = "image/*", disabled = false, onchange } = $props();
  let el = $state(), got, shown;
  // only what didn't come from the kit goes back in: a File as a picture, else src
  $effect(() => {
    const v = value, s = src;
    if (!el?.nkSet || (v === got && s === shown)) return;
    got = v; shown = s;
    el.nkSet(v ? URL.createObjectURL(v) : s || null);
  });
  const set = (v) => { got = value = v; onchange?.(v); };
</script>
<div style="display:contents">
  <label bind:this={el} class="nk-avatar-upload" data-max-bytes={maxBytes} aria-label={label} use:nk={{ onchange: set }}><input type="file" {accept} {disabled}><span class="nk-avatar is-large">{initials}</span></label>
</div>
