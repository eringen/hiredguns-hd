# Hired Guns HD

A Three.js / WebGL HD edition of the browser port of Amiga CD32 *Hired Guns*,
split into its own project while the original pixel-faithful port continues in
its separate repository.

## Same mechanics, HD presentation

All core gameplay mechanics stay faithful to the original game and run on the
same authoritative simulation core (`src/`):

- Four-character split viewports, tile-based movement, and team-follow routing
- All 47 development and CD32 maps with original puzzles, switches, lifts, doors, pushable blocks, and tides
- Inventory, equipment condition, combat, grenades, psionics, monster spawning, and radio chatter
- Campaign progression, five save slots, single-player, and WebSocket multiplayer

All WebGL camera interpolation, animations, and shader effects are
presentation-only and never alter authoritative simulation positions or rules.

## What's added in the HD version

- **Three.js WebGL renderer (`web/hd-renderer.mjs`)**: Renders each character viewport at 4× resolution (`576×336` view / `640×412` HUD panel) with PBR materials, world-space ground texturing, smooth fixture lighting, animated water surface ripples, depth-tinted underwater fog, rain on the Abandoned Depot, and telescoping hydraulic lift columns. Add `?renderer=classic` to the URL to switch back to the classic 2D renderer.
- **Smooth motion interpolation (`web/hd-motion.mjs`)**: Eased movement, turning, elevator steps, door retraction, pushable block slides/falls, and continuous flame travel across ticks and multiplayer snapshots.
- **3D character models (`web/isometric-textures/models/`)**: Animated GLB squad models (currently Cheule and CIM, with idle, movement, and death animations), plus an isometric scene viewer (`isometric.html`) with built-in texture and environment editors (`web/texture-editor.mjs`, `web/environment-editor.mjs`).
- **WebGL combat & damage effects**: Resolution-independent shader overlays for claw strikes, poison splatter, and drowning bubbles (`web/hd-damage.mjs`), GPU flame projectiles with trails and dynamic point lights, and grenade/stun detonation shaders (`web/hd-explosions.mjs`).
- **Optional Tactical Monster AI**: Toggleable in the pause and multiplayer menus (`Monster AI: Classic / Tactical`). Classic behavior is the default; Tactical mode lets monsters route around fire and react to visible gunfire and empty-weapon clicks without reading hidden inventory state.
- **HD audio replacements (`web/audio/`)**: Higher-quality stereo WAV/MP3 replacements for select weapons and ambience (Naomi Launcher, Mounted Mini-Gun, Depot Ambience, Underwater Ambience) alongside the original extracted Amiga sound effects and rendered tracker music.

## Setup and build

Requires Python 3.9 or later, Pillow (`python3 -m pip install Pillow`), Node.js,
`make`, `curl`, a C compiler, CMake, and FFmpeg with MP3 encoding (used to
render the archived tracker music; the first build downloads libxmp 4.6.2 and
verifies its checksum).

1. Install Node dependencies (`three` and `ws`):

```sh
npm ci
```

2. Fetch and verify the archived Amiga CD32 reference files (once):

```sh
make source
```

Or import an existing archive:

```sh
python3 tools/import_source.py /path/to/HiredGunsCD32_DevFiles.tar.xz
```

3. Build and serve the game:

```sh
make preview
```

This builds into `build/preview/` and serves single-player at
`http://localhost:8000/` (and the isometric viewer at
`http://localhost:8000/isometric.html`). For an existing build, run:

```sh
python3 tools/serve.py --bind 0.0.0.0 --port 8000
```

### Multiplayer

Build assets with `make preview-build`, then run:

```sh
PUBLIC_ORIGIN=https://your-host.example npm run multiplayer
```

This serves HTTP and WebSocket traffic on port `8013`. The host chooses
Multiplayer, player count, game type, Monster AI mode, characters, and mission,
then shares the invite link. Campaign progress belongs to the room; empty rooms
expire after two minutes. Disk saves are single-player.

### Verification scripts

```sh
node tools/check-gameplay.mjs
node tools/check-hd-motion.mjs
node tools/check-tactical-ai.mjs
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

## Optional Amiga CD32 reference build

Run `make reference-build` to download Scripted Amiga Emulator and install
`amitools` in a local virtual environment, then open
`http://127.0.0.1:8000/original.html` and select your 512 KiB `kick40060.CD32`
ROM to compare directly against the archived CD32 beta.

## Reference files and layout

- `src/` — authoritative portable game logic (level loader, combat, machinery, inventory, psionics, audio, networking).
- `web/` — Three.js HD renderer, shaders, motion interpolation, 3D models, audio replacements, HUD, menus, and isometric/editor tools.
- `tools/` — asset builders, test scripts, local server, and multiplayer server.
- `docs/` — [source audit](docs/source-audit.md) and [porting plan](docs/porting-plan.md).
- `external/original/HiredGunsCD32_DevFiles/` — verified reference files (Git-ignored). Source: [Internet Archive development files](https://archive.org/details/hired-guns-cd-32-dev-files).
