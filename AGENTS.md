# BrickMaster model authoring

For a new puzzle, start with [the workflow](docs/MODEL_GENERATION.md), [format](docs/MODEL_SPEC.md),
[examples](docs/MODEL_EXAMPLES.md) and [review checklist](docs/MODEL_QUALITY.md).
Use [the JSON Schema](schemas/model.schema.json) for structured output. Node 18+ runs the tools without npm packages.

1. Author one JSON file in `models/<tier>/<id>.json`. Keep published IDs stable because saves reference them.
2. Run `node tools/validate-model.js --json`. Repair the model for any errors and review warnings.
3. Run `node tools/preview-model.js models/<tier>/<id>.json`. Inspect the PNGs in `preview/<id>/`.
4. Run `node tools/build-models.js`, then `node tools/build-models.js --check` and `node tools/test-models.js`.
5. Check the puzzle in the browser in English and Russian. Report any checks that could not run.

Include the source JSON, generated `brickmaster2/js/schemes.js`, both language files and stamped
`index.html` in the change. The build owns everything below the generated names marker in each
dictionary. Above it, keep the UI entries in double-quoted JSON syntax with a trailing comma before
the marker. Keep plain browser scripts so the game still works from disk. Do not edit the renderer,
weaken validation or change shape definitions to make a particular design pass.

The catalog regression test also checks the approved entries in `tools/fixtures/catalog.json`.
For a new puzzle, review the new name, order and planned steps, then add only its entry
in catalog order. Run `node tools/test-catalog.js`. See [regression checks](docs/REGRESSION.md).
Keep existing entries intact when adding a puzzle.

## Game development

Use the Node version in `.nvmrc` and follow the [development and release instructions](README.md).
Run `npm ci` for game development. After game module or dependency changes, run
`npm run disk:build` and include changed disk and vendor outputs with the stamped HTML.
Keep config.js and pieces.js usable in the Node VM without npm packages. Run the
[Pages checks](.github/workflows/pages.yml) with `BASE_URL=/brickmaster/` and verify
the offline entry separately. Model-only changes still follow the workflow above.
