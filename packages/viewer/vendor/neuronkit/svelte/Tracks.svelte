<script>
  // <Tracks bind:tracks bind:frame length={240} fps={24} label="Hero shot v4" onseek={(f) => …} />
  // tracks: [{ id, name, group?, keys: [{ frame, kind? }], clips: [{ start, end, name }] }].
  // Edits come back as tracks on release; frame follows the playhead while scrubbing
  // (onseek too), and setting frame moves it. fps is read once.
  // Load the family:  import "neuronkit/css/tools.css";
  import { untrack } from "svelte";
  import { nk } from "./nk.js";
  import "../js/tools.js";
  let { tracks = $bindable([]), frame = $bindable(0), length, fps, label, onchange, onseek } = $props();
  let el = $state(), seen = untrack(() => JSON.stringify([tracks, length]));
  const [first, start] = untrack(() => [JSON.stringify(tracks), frame]);
  // only a change that didn't come from the kit goes back in (a reload drops the selection)
  $effect(() => { const s = JSON.stringify([tracks, length]); if (s !== seen && el?.nkSet) { seen = s; el.dataset.length = length ?? ""; el.nkSet($state.snapshot(tracks)); } });
  $effect(() => { el?.nkSeek?.(frame); });
  $effect(() => {
    const node = el, seek = (e) => { frame = e.detail.frame; onseek?.(frame); };
    node?.addEventListener("nk:seek", seek);
    return () => node?.removeEventListener("nk:seek", seek);
  });
  const got = (v) => { seen = JSON.stringify([v, length]); tracks = v; onchange?.(v); };
</script>
<div bind:this={el} class="nk-tracks" data-tracks={first} data-length={untrack(() => length)} data-fps={fps} data-frame={start} aria-label={label} use:nk={{ onchange: got }}></div>
