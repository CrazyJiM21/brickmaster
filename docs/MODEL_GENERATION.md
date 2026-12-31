# Creating a puzzle

Start with the subject, tier, approximate number of pieces and three recognizable features.
Sketch side and top silhouettes on a common grid. Pick the long axis and center line.
Reserve space for details such as lamps or a hook. Build the largest masses first.
Bridge joints in successive layers. Inspect negative space around wheels, arches and arms.

| Tier | Target pieces | Typical step budget | Maximum pieces per step |
|---|---:|---:|---:|
| easy | 6–25 | 3–10 | 3 |
| medium | 26–65 | 8–18 | 4 |
| hard | 66–120 | 15–30 | 5 |

Only piece budgets produce warnings. These are design targets. Review long chains separately.
For instance the excavator has 23 pieces but 13 steps because the bucket hangs from the arm.

Use [layers or explicit pieces](MODEL_SPEC.md). Choose an unused id and order. The converter
writes the opposite format to stdout. Always redirect into a different file. Converted copies
with the same ID belong outside the catalog. For example, from the repository root run

```sh
node tools/convert-model.js models/easy/m2-car.json > car-pieces.json
node tools/convert-model.js car-pieces.json > car-layers.json
```

To add a design, save its source in the correct tier. Run these commands, substituting your
own file for the example.

```sh
node tools/validate-model.js models/medium/fire-truck.json --json
node tools/preview-model.js models/medium/fire-truck.json
node tools/validate-model.js
node tools/build-models.js
node tools/build-models.js --check
node tools/test-models.js
```

Validation returns exit code 1 on error. Parse `ok`, `reports` and `errors` for automation.
Fix the first error per file and repeat. A selected file still shares the catalog's ID
namespace. The preview command accepts a standalone file outside the catalog and an optional
second argument for the output directory. It overwrites the eight named PNGs there.
It needs Chrome or Chromium, WebGL and the tracked brickmaster2/vendor/three.min.js file.
Set CHROME_BIN to the browser executable if needed. The tool uses a temporary browser
profile and limits sheets to 200 steps. Validation, conversion, building and tests run offline.

Inspect [visual quality](MODEL_QUALITY.md) before publishing. The build regenerates the
catalog, both name tables and asset versions. The game never fetches the JSON files.
The check flag compares generated JS with sources without writing. Tests compare catalog
metadata, geometry, steps and round trips and exercise rejection cases.

## Prompt for a standalone generator

> Design a BrickMaster puzzle for [subject], [tier], around [count] pieces, with [features].
> Follow the attached MODEL_SPEC.md, model.schema.json and example JSON. Return one JSON
> object. Give it a new stable ID and names in English and Russian. Keep neighboring pieces
> distinct and bridge seams. If tools are available, follow AGENTS.md, inspect the preview
> and iterate until the checks pass. Otherwise return the candidate as unverified.
