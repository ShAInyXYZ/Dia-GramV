# .dgv.json format

```jsonc
{
  "dgv": 1,
  "meta": { "title": "…", "description": "…", "updated": "2026-08-26", "colorBy": "kind" | "status", "edgeStyle": "routed" (default) | "floating" | "straight",
            "driftIgnore"?: [ "docs", "scripts/**" ] },
  "frames": [ { "id", "label", "tone"?: neutral|amber|cyan|violet|green|rose, "note"?, "ack"?, "position"?: {x,y}, "size"?: {width,height} } ],
  "nodes":  [ { "id", "kind", "label", "sublabel"?, "note"?, "frame"?, "tech"?, "status"?: todo|wip|done|blocked|failed|update,
                "path"?: "internal/api" | [ "panel/src/**/*.svelte", "panel/package.json" ],
                "tags"?: [], "ports"?: [ { "id", "protocol"?, "dir"?: in|out|both, "shape"? } ], "position"?: {x,y}, "ack"? } ],
  "edges":  [ { "id", "source", "target", "kind"?: sync|async|data|import|deploy|control, "protocol"?, "label"?,
                "sourcePort"?, "targetPort"?, "payload"?, "note"?, "ack"?, "flags"? } ],
  "history"?: [ { "at", "by": agent|viewer, "type": node|edge|frame|meta, "id", "op": add|remove|rename|change|flag|resolve, … } ]
}
```

Any frame, node or edge may carry `flags`: `[ { "id": "f1", "kind"?: issue|idea|question, "title", "note"?, "fix"?, "by"?, "at"? } ]` — an architecture judgement pinned to that element, raised with `dgv_flag` and removed with `dgv_resolve`. Lint reports each as `flag/<kind>` (issue = warning; idea, question = info); `ack` does not silence them. The viewer draws a ⚑ bubble on the element.

`history` is written by the store on every save, by diffing the file against the one being written; never edit it by hand. Positions and sizes are not diffed — only the architecture. Entries: `add` / `remove` (`kind`, `label`), `rename` (`to`), `change` (`fields: [{ field, from, to }]`), `flag` / `resolve` (`flag: { id, kind, title }`). Capped at 300. `dgv_history` reads it; `dgv_read` shows the tail.

`ack` is a one-line reason on any element: its lint **warnings** become info carrying that reason. Errors cannot be acknowledged. Use it only after checking the warning is intentional, and say why in the ack.

`path` ties a node to the code that implements it: a file, a directory (which claims everything under it), a glob (`**` crosses directories, `*` does not), or a list. `dgv_drift` checks every path exists and that every directory of code belongs to some node; `meta.driftIgnore` lists what is deliberately outside the diagram.

Positions are absolute canvas pixels; nodes are 260 px wide and as tall as their text and ports need. A file with no positions at all is laid out when it is opened; an element without one is placed next to its frame's others. Membership is explicit (`node.frame`) — never inferred from geometry. Frames do not nest.

## Node kinds

| kind | drawn as | meaning |
|---|---|---|
| ui | window with a title bar | user-facing surface: web panel, desktop window, mobile screen, TUI |
| service | plain card | a running process that owns logic: backend, core, daemon |
| api | capsule | a named interface surface: REST/gRPC/WS endpoint set, gateway, SDK facade |
| module | brick with studs | internal package / library inside a program; linked by import, not network |
| program | card with a cut corner | an executable: CLI, script, job runner, standalone binary |
| worker | toothed edge | background processor: queue consumer, cron, scheduler |
| db | drum | relational / document / graph database with a schema |
| cache | memory stick | ephemeral key-value store: redis, in-memory LRU |
| storage | folder | files, blobs, object storage, model weights on disk |
| queue | pipe | message bus, topic, event stream, job queue |
| bridge | hexagon | translator between two worlds: IPC shim, FFI, webview bridge, protocol adapter |
| sidecar | card with a rider | optional helper process, usually another language/runtime |
| model | chip with pins | ML model or serving engine consumed by the system |
| external | dashed outline | third-party service or SaaS you do not control |
| device | phone | remote hardware: phone, sensor, another machine on the tailnet |
| infra | rack unit | proxy, load balancer, container host, tunnel |

## Edge kinds

sync (solid) · async (dashed) · data (dotted, thick) · import (thin) · deploy (long dash) · control (dash-dot)

## Lint codes

| code | severity | meaning / fix |
|---|---|---|
| schema/invalid | error | shape problem at the named path |
| ref/duplicate-id, ref/missing-node, ref/missing-frame, frame/cycle | error | dangling or looping references |
| port/undeclared | error | edge names a port the node does not declare — add the port or retarget |
| port/direction | error | edge enters an `out` port (or leaves an `in` port) |
| port/protocol-mismatch | error | edge protocol ≠ port protocol — change one, or add a bridge |
| graph/import-cycle | error | modules import each other in a loop |
| port/unbound | warning | a call edge (sync/async/data) into a node that declares ports names none |
| contract/unspecified | warning | cross-kind edge with no protocol and no label |
| kind/store-initiates | warning | a db/cache/storage is the source of a sync/async edge |
| kind/import-not-module | warning | `import` edge where neither end is a module |
| kind/import-across-programs | warning | import between different top-level frames (process boundary) |
| kind/bridge-one-sided | warning | bridge touches < 2 other nodes |
| kind/api-unused | warning | api with no callers |
| graph/orphan | warning | node with no edges |
| graph/self-loop | warning | edge to itself |
| frame/empty | warning | frame with no members |
| layout/overlap, layout/outside-frame | warning | run layout |
| kind/store-access, kind/module-loose, kind/external-inside, graph/shared-store, contract/unknown-protocol, layout/unplaced, status/missing | info | advice |
| flag/issue | warning | a flag raised with `dgv_flag` — an architecture judgement, not a rule; resolve it, never ack it |
| flag/idea, flag/question | info | a softer flag |

## Drift codes (`dgv_drift`)

Lint asks whether the plan is coherent; drift asks whether it is true of the code on disk.

| code | severity | meaning |
|---|---|---|
| `drift/missing` | error | a node's `path` matches nothing — the code moved, or the node describes something that is not there |
| `drift/unclaimed` | warning | a directory of code that no node's `path` covers |
| `drift/shared` | warning | two nodes claim the same file — one of them is wrong |
| `drift/unmapped` | info | a node with no `path`; fine for devices, externals and stores |

`ok` is true only with nothing missing and nothing unclaimed. A diagram with no `path` at all is reported as not linked, and unclaimed directories are not listed for it.
