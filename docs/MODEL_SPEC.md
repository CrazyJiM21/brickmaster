# BrickMaster model format

One UTF-8 JSON object per file. See [the schema](../schemas/model.schema.json) for the full palette,
required properties and limits. The validator uses the game's actual grid and planning functions.
JSON Schema alone cannot verify geometry.

## Metadata

| Field | Rule |
|---|---|
| id | Globally unique lowercase ASCII letters, digits and internal hyphens. No UI keys. Use the same filename stem. |
| tier | easy, medium or hard. Use the matching directory. |
| order | Non-negative integer. Within a tier, smaller values appear first. Ties use filename order. |
| icon | Short plain-text symbol, typically one emoji. |
| name | Object with nonempty plain-text en and ru strings. Avoid markup and template delimiters. |

Choose exactly one geometry format. All dimensions count grid cells. X runs right, Y up, Z from
back to front. Width and depth are 1–50, height 1–40. The origin in the source is the lowest
back-left cell. The game subtracts floor(width/2) and floor(depth/2) from X and Z on import.
Use a close-fitting box so the model sits near the center.

## Layers and colors

`layers[y][z][x]` indexes a character. The first layer touches the plate. Every layer has the
same row count and every row has the same length. A dot is air. Each other symbol belongs to
one key of `colors`. Keys may group symbols sharing a lowercase palette hex value. Use simple
letters or digits, one UTF-16 code unit per symbol. Whitespace and dots are reserved.

Flood-fill each mark within one layer along the four cardinal directions. Each component must
fill its bounding rectangle and match one horizontal shape in either orientation. Diagonally
separated components can reuse a mark. Different marks of the same color keep adjacent bricks
separate. Repeated isolated 1×1 marks at consecutive heights merge into columns. The parser takes
three cells at a time except that a run of four becomes two pairs. Alternate marks to keep
separate bricks.

## Size and pieces

`size` lists **width, depth, height**. The six fields on every piece are `shape, rot, x, y, z, c`.
Coordinates are nonnegative integers at the minimum corner. The color c is a lowercase palette
hex value. No two occupied cells may coincide. All cells must fit inside size.

| Shape | Dimensions in cells |
|---|---|
| 1x1, 1x2, 1x3, 1x4 | One cell high, footprint 1 by 1 through 1 by 4 |
| 2x2, 2x3, 2x4 | One cell high, footprint 2 by 2 through 2 by 4 |
| p2, p3 | One cell footprint, height 2 or 3 |

For exact orientation use `Pieces.dims(shape, rot)`, which returns **X, Y, Z**.
Rotation 0 uses SHAPES in config.js. Rotation 1 exchanges X and Z. Print the authoritative
table for the checkout with this command.

```sh
node -e 'const {SHAPES,Pieces}=require("./tools/model"); for(const s of Object.keys(SHAPES)) console.log(s, Pieces.dims(s,0), Pieces.dims(s,1))'
```

Conversion preserves geometry and color. It may relabel marks, reorder pieces and normalize
rotations of square footprints. A model compiles to layers for the existing runtime.

## Assembly rules

For each pair of distinct bricks A and B, add an undirected edge if some cells a in A and b
in B share X and Z and satisfy abs(a.y − b.y) = 1. Side contact creates no edge. The finished
graph must have one connected component and at least one brick on the plate.

Start with an empty set P of placed bricks. In each round take all unplaced bricks whose
minimum Y is zero or which have an edge to P. Sort by Y, then X, then Z ascending. Take the
first K bricks, then add the entire batch to P. K is 3, 4 or 5 for easy, medium or hard.
Support from above is legal. No brick needs another brick from its own batch. The validator
rejects an unsupported fallback step even if the game planner returns one.

Piece count is measured after merging pillars. The minimum step count is ceil(count / K).
Use the reported step count for budgeting. A hanging chain can add one step per brick.
