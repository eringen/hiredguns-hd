# Hired Guns HD

A Three.js / WebGL HD edition of the browser port of Amiga CD32 *Hired Guns*,
split into its own project while the original pixel-faithful port continues in
its separate repository.

HD runs independently from this checkout: game data is JSON, and all images,
audio, models and libraries are packaged in `web/`. Original `.map`, `.bin`,
`.dat`, disk images and the original project checkout are not required. The
HD page and modules live under `/game/` so they cannot reuse cached code from
the original game when both projects use the same local port.

## Same mechanics, HD presentation

All core gameplay mechanics stay faithful to the original game and run on the
same authoritative simulation core in `web/game/`:

- Four-character split viewports, tile-based movement, and team-follow routing
- All 47 development and CD32 maps with original puzzles, switches, lifts, doors, pushable blocks, and tides
- Inventory, equipment condition, combat, grenades, psionics, monster spawning, and radio chatter
- Campaign progression, five save slots, single-player, and WebSocket multiplayer

All WebGL camera interpolation, animations, and shader effects are
presentation-only and never alter authoritative simulation positions or rules.

## What's added in the HD version

- **Three.js WebGL renderer (`web/game/hd-renderer.mjs`)**: Renders each character viewport at 4× resolution (`576×336` view / `640×412` HUD panel) with PBR materials, world-space ground texturing, smooth fixture lighting, animated water surface ripples, depth-tinted underwater fog, rain on the Abandoned Depot, and telescoping hydraulic lift columns. Add `?renderer=classic` to the URL to switch back to the classic 2D renderer.
- **Smooth motion interpolation (`web/game/hd-motion.mjs`)**: Eased movement, turning, elevator steps, door retraction, pushable block slides/falls, and continuous flame travel across ticks and multiplayer snapshots.
- **3D character models (`web/isometric-textures/models/`)**: Animated GLB squad models (currently Cheule and CIM, with idle, movement, and death animations), plus a separate isometric level editor in `tools/level-editor/`.
- **WebGL combat & damage effects**: Resolution-independent shader overlays for claw strikes, poison splatter, and drowning bubbles (`web/game/hd-damage.mjs`), GPU flame projectiles with trails and dynamic point lights, and grenade/stun detonation shaders (`web/game/hd-explosions.mjs`).
- **Optional Tactical Monster AI**: Toggleable in the pause and multiplayer menus (`Monster AI: Classic / Tactical`). Classic behavior is the default; Tactical mode lets monsters route around fire and react to visible gunfire and empty-weapon clicks without reading hidden inventory state.
- **HD audio replacements (`web/art/audio/`)**: Higher-quality stereo WAV/MP3 replacements for select weapons and ambience (Naomi Launcher, Mounted Mini-Gun, Depot Ambience, Underwater Ambience) alongside the original extracted Amiga sound effects and rendered tracker music.

## Run the game

Serve the checked-in `web/` directory with any static HTTP server, or run this
command from the **hiredguns-hd** repository root with Python 3:

```sh
python3 tools/serve.py
```

Open `http://localhost:8000/game/` to play or
`http://localhost:8000/tools/level-editor/?map=7` to design levels. Single-player includes Three.js and all game assets.
`make preview` starts the same server. The editor’s **Open game** launches the
selected checked-in mission at `/game/`; **Play draft** launches the local draft.

### Editing mission maps

Each file in `web/maps/` holds one mission. Its numeric filename supplies the ID in
the checked-in `web/levels.json` mission catalog. For Abandoned Depot, edit `web/maps/7.json`
or open `/tools/level-editor/?map=7` in the preview.

The three cell planes (`terrain`, `automap`, and `contents`) use unsigned
32-bit words indexed by `(floor * depth + y) * width + x`. Each printed row
covers one map row. Button targets for terrain and hatch actions use cell
indices. Lift and door actions use indices into their respective arrays.

The isometric tool supports cell/group texture wrapping, shader presets, lights,
signs, buttons, lifts, loot and monster variants with custom health and shields.
Decorative dirt, stones, debris, GLB props and wall decals do not affect collision.
Footsteps combine each character's sound with the supporting surface's profile.

**Export map JSON** includes the whole mission. The optional `design` object stores
cell groups, material assignments, placements and sound settings; existing global
surface/environment edits stay in `presentation.project`. **Rebuild preview**
refreshes the scene, and **Play draft** opens the HD game using the browser draft.
Save the export over `web/maps/<id>.json` to share or deploy it. Multiplayer always
loads checked-in maps, never a player's local draft. See [Level authoring](docs/level-design.md)
for the workflow, coordinates and JSON contract.

Update `web/levels.json` for mission menu changes. Briefing panels and
classic sky images are editable PNGs in `web/art/`.

### Multiplayer

Install the Node.js server dependency and start the multiplayer server:

```sh
npm ci
PUBLIC_ORIGIN=https://your-host.example npm run multiplayer
```

This serves HTTP and WebSocket traffic on port `8013`. The host chooses
Multiplayer, player count, game type, Monster AI mode, characters, and mission,
then shares the invite link. Campaign progress belongs to the room; empty rooms
expire after two minutes. Disk saves are single-player.

### Verification scripts

```sh
npm run check:standalone
npm run test:data
python3 tools/test-preview-server.py
node tools/check-gameplay.mjs
node tools/check-hd-motion.mjs
node tools/check-tactical-ai.mjs
npm run test:design
npm run test:multiplayer
```

## Controls

Start a campaign to select four of the twelve characters (Left/Right to browse,
Enter to add, Backspace to remove; Training assigns Cheule, CIM, Rorian, and
Jenillee). On the campaign map, move the crosshair with arrow keys (or tap a
destination) and press Enter to deploy. On a completed area, F1 replays and F2
travels there.

In a mission:

- **1–4**: Select active character. Click a character's yellow team square to link/unlink them for group movement.
- **Mouse**: Click directly on any viewport — upper centre walks forward, lower centre backs up, sides turn, lower corners strafe. Left-click centre uses the held item, fires, or pushes a block; right-click centre pulls or reloads. Right-click the lower-left pickup icon to pick up ground items.
- **Keyboard**: Arrow keys move/turn, `Shift+Left/Right` strafe, `Shift+Down` or `P` pulls, `Shift+Up` cycles grenade throw power, `Space` fires/throws, `E` interacts, `Escape` opens the mission menu (including Save/Load slots `F1–F5` and the Classic/Tactical Monster AI toggle).
- **HUD tabs**: View, Store, DTS, and Stats. In Store, click the middle pack item to equip or the held item to stow.
- **Developer console**: Evaluate `details` in the browser console to reveal extra HTML controls.

### Phone and tablet controls

Rotate to landscape. Tap the view regions to move, turn, strafe, or interact;
hold for ~0.5 s and release for right-click actions (pull/reload). Hold the
centre throw area with a grenade equipped to charge throw power (drag away to
cancel). Use the on-screen thumb pads for simultaneous movement and strafing,
**Fire** for bursts, **Pull / reload**, **Throw power**, and **Store** for
inventory management.

## Project layout

- `web/game/` contains the HD entry point and shared simulation/rendering modules.
- `web/` contains the mission catalog and packaged media; its index forwards to `/game/`.
- `web/maps/` contains the 47 editable mission documents.
- `web/art/`, `web/styles/`, and `web/isometric-textures/` contain game assets.
- `tools/level-editor/` contains the isometric authoring tool and its surface/environment controls.
- `tools/` contains launchers, the multiplayer server, and verification scripts.
- `docs/` contains the historical source audit and porting plan.
