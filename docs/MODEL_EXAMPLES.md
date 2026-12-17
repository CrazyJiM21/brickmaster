# Worked examples

[Duck](../models/easy/e2-duck.json) has six bricks in five steps. The first two rows of
`.ooo.` form one 3×2 footprint. The fourth layer's two rows of `..yoo` form separate
1×2 and 2×2 footprints. The top brick ties the head together.

[Car](../models/easy/m2-car.json) demonstrates marks for adjacent bricks of the same color.
The rows `rrrRRR`, `rrrRRR`, `RRRrrr`, `RRRrrr` yield four 3×2 footprints. The next
layer spans these seams. Replacing R with r would create an unsupported 6×4 shape.

[Excavator](../models/easy/excavator.json) shows attachment from above.
[Fire truck](../models/medium/fire-truck.json) uses repeating rungs and a contrasting light bar.
[Tower crane](../models/hard/tower-crane.json) uses alternating cross rails and a hanging hook.

## Minimal explicit fixture

This small bridge intentionally falls below the easy piece target. Both posts are placed in
step one. The cap in step two connects them. Removing it leaves two disconnected components.

```json
{
  "id": "tiny-bridge", "tier": "easy", "order": 100, "icon": "🌉",
  "name": {"en": "Tiny Bridge", "ru": "Мостик"},
  "size": [2, 2, 3],
  "pieces": [
    {"shape":"p2","rot":0,"x":0,"y":0,"z":0,"c":"#374151"},
    {"shape":"p2","rot":0,"x":1,"y":0,"z":1,"c":"#374151"},
    {"shape":"2x2","rot":0,"x":0,"y":2,"z":0,"c":"#dc2626"}
  ]
}
```

Equivalent geometry in layers uses `"colors":{"k":"#374151","r":"#dc2626"}` and
`"layers":[["k.",".k"],["k.",".k"],["rr","rr"]]`.
