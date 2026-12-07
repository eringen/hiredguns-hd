# Level authoring

Run `python3 tools/serve.py` and open
`http://localhost:8000/tools/level-editor/?map=7`. The editor source lives in
`tools/level-editor/`; shipping `web/` publishes only the game. The multiplayer
server does not serve the editor. The game entry point is `/game/`, with every runtime module in `web/game/`.
This keeps the HD runtime separate from the original game’s browser cache.
The preview server redirects old
`/isometric.html` links to the new tool.

## Workflow

1. Select cells with Shift-click, or enter a start/end coordinate to select a box.
   Ctrl/Command + Shift-click adds cells. Save useful selections as named groups.
2. Create a material and choose world, group, or per-cell coordinates. Set texture
   width/height in cells, offset and rotation. **Wrap around box edges** continues
   the horizontal texture around the four sides of a cell or group's bounding box;
   top/bottom faces use planar mapping. Planar projection also works on irregular
   groups. Assign the material to all surfaces, a surface type, or a single face.
3. Add placements at the first selected cell. Choose an existing placement to edit
   it, or **Inspect existing object at cell** to edit original monsters, loot,
   buttons and lifts through an override. Use the cell geometry controls to paint
   floors, walls, stairs, or empty space.
4. **Rebuild preview** saves the draft and reloads the scene. **Play draft** opens
   the HD game with the full local draft. **Undo** covers design operations during
   the current editing session. Global surface/environment controls retain their
   existing live preview workflow.
5. **Export map JSON**, save it over the corresponding `web/maps/<id>.json`, then
   reload the game. **Import project** accepts a complete map JSON or the older
   appearance-only project. Browser drafts are local to the browser and origin;
   they do not edit repository files. **Discard browser draft** returns to the
   checked-in map. Export first if you want to keep it.

Use root-relative asset URLs such as `/isometric-textures/example.png` and
`/art/audio/boots.wav`. Place new assets inside `web/` before sharing the map.
Surface controls also accept uploaded images in the older global surface editor.
Custom GLB models must use their intended cell-scale dimensions; the placement
size fields multiply the model's scale.

## JSON contract

Maps remain `version: 1`. The original cell planes and machinery tables stay as
the baseline. An optional `design` object, also `version: 1`, contains authoring
overrides. `web/game/level-design.mjs` validates and compiles these on both client and
server. Every game session receives its own mutable state; loading a design never
rewrites the source JSON or another room's state.

| Field | Meaning |
| --- | --- |
| `design.groups.<id>.cells` | Selected `[x, y, floor]` coordinates. |
| `design.materials.<id>` | Colour/normal/roughness textures, PBR parameters, shader preset, wrapping, and footstep surface. |
| `design.surfaces[]` | Ordered material assignments to `cells` or a named `group`; later matching entries win. Optional `surface` and `faces` restrict the assignment. |
| `design.cells[]` | Optional raw `terrain`, `automap`, or `contents` replacements at a `cell`, applied before entity placements. |
| `design.entities[]` | Gameplay placements or visual-only props. Each has a unique `id`, `kind`, and `cell`. |
| `design.audio.characters.<character id>` | Optional character footstep `sample` URL, `pitch` multiplier and `volume` multiplier. |
| `presentation.textures` | Existing mission-wide HD texture configuration. |
| `presentation.project` | Existing global surface layers, painted glows, bloom and sky. |

Surface names include `walls`, `floors`, `ground`, `metal`, `stairWalls`,
`stairTreads`, `stairRisers`, `landings`, `elevator`, `column`, `ceiling`, `caps`,
`doorUpper`, `doorLower`, `water`, `field`, and `*` for all. Faces are `north`
(-y), `south` (+y), `east` (+x), `west` (-x), `up`, and `down`.

```json
{
  "version": 1,
  "groups": {
    "loading_bay": {"cells": [[15,13,11], [16,13,11]]}
  },
  "materials": {
    "steel": {
      "url": "/isometric-textures/steel.png",
      "normal": "/isometric-textures/steel-normal.png",
      "shader": "standard",
      "color": "#ffffff",
      "roughness": 0.6,
      "metalness": 0.8,
      "mapping": {
        "space": "group",
        "projection": "box",
        "scale": [2,1],
        "offset": [0,0],
        "rotation": 0
      },
      "footstep": "metal",
      "contact": "/art/audio/steel-contact.wav"
    }
  },
  "surfaces": [{"group":"loading_bay", "material":"steel", "surface":"*"}],
  "entities": [
    {"id":"guard", "kind":"monster", "cell":[16,13,11], "type":33, "health":90000, "shield":20000, "direction":3, "delay":0},
    {"id":"rubble", "kind":"decoration", "cell":[15,13,11], "shape":"debris", "size":[1,0.6,1], "rotation":20},
    {"id":"stain", "kind":"decal", "cell":[15,12,11], "face":"south", "url":"/isometric-textures/stain.png", "size":[0.8,0.5], "opacity":0.7}
  ],
  "audio": {"characters":{"0":{"sample":"/art/audio/boots.wav", "pitch":0.9, "volume":1}}}
}
```

This is the value of `map.design`, not a replacement for the complete map. The
example asset filenames are placeholders for your own assets.

## Placement fields

| Kind | Fields and behavior |
| --- | --- |
| `monster` | `type` is the equipment monster variant index; `health` defaults to 65535, `shield` to 0. Both use the game's integer fitness/damage units. Shields absorb damage before health. `direction` is 0–3 (N/E/S/W). `delay` uses the existing hatch counter: 0 starts immediately, 4095 waits for a trigger, 4094 is random, 4093 disables hatching. Monsters need open cells. The existing 32-active-monster limit remains. |
| `loot` | `item` equipment ID, `ammo` and `damage` (0–255). Pick-up, inventory and multiplayer use the normal game logic. |
| `button` | `slot` (0–31), `press` and `release`, each `{op,target}`. Uses the existing machinery action codes. Terrain/hatch targets are cell indices; lift/door targets are slots. Inspecting an original button preserves its links. |
| `lift` | `slot` (0–31), `min`, `max`, optional `direction` (0 stopped, 1 up, 2 down), `auto` (0 buttons only, 1 up, 2 down, 3 both). `cell[2]` is its starting height. Compiles a clear shaft and a real platform carrying players/items. |
| `sign` | `text`, `face`, `size:[width,height]`, optional `color`. Drawn text panel; does not modify collision. |
| `light` | Optional `color`, `intensity`, `reach`. At most 16 authored point lights, in addition to existing fixtures/glow lights. |
| `decoration` | `shape`: `dirt`, `stones`, `debris`, or `model` with a GLB `url`; optional `size:[x,height,y]`, `material`, `color`. Scatter is deterministic. |
| `decal` | Image `url`, `face`, `size:[width,height]`, optional tint `color` and `opacity`. Omit the image for a flat colour patch. |

Visual placements accept `offset:[x,height,y]` in cells and `rotation` in degrees.
Decals/signs rotate in their face plane; props rotate around the vertical axis.
`down` attaches to a cell's lower face (a floor stain normally belongs to the
`up` face of the supporting cell below). Offsets allow finer placement.

Decorations and decals are absent from gameplay occupancy, collision and shot
tests. They may visually overlap cells or each other. Their materials can use the
same mapping settings as level surfaces. PBR `standard`, `emissive`, and `unlit`
are supported shader presets; map JSON does not contain executable shader code.

Original doors and their wiring remain in the existing `doors` table; buttons
can target them. Removing an authored override restores its baseline object. To
remove an original object permanently, edit its baseline plane/table or replace
the relevant cell data.

## Footsteps

Character identity and floor contact are combined. The character retains their
original `stepPeriod`, with optional custom sample/pitch/volume. The supporting
surface contributes the `stone`, `dirt`, `metal`, `water`, or `silent` profile.
`auto` derives a profile from the original terrain; water takes precedence.
Profiles change filtering and volume; metal also adds a quiet contact layer.
An optional material `contact` URL supplies a different contact layer. Wall-only
or side-face assignments do not change footsteps. Decorative props do not change
the supporting floor's sound.

The isometric character animation and normal grid movement use the same resolver.
Multiplayer broadcasts the resolved sound parameters from the authoritative move,
so listeners hear the same surface/character combination.

## Verification

`npm run test:design` checks all legacy JSON round trips, room isolation, placement
compilation, shields, lift controls, decorative collision invariance and footsteps.
`npm run check:standalone` verifies every packaged JSON document, all 47 missions,
local module imports and the absence of original binary assets.
`npm run test:data` checks JSON-only loading. Existing gameplay, motion, tactical
AI and multiplayer checks remain applicable. With Playwright and Chrome installed,
`node tools/check-level-editor.cjs http://localhost:8000` verifies Open game,
export/import and Play draft while rejecting any original binary-data requests.
