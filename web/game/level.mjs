import {compileDesign} from './level-design.mjs';
// JSON planes use x-fastest order, then y, then floor.
export function readLevel(data) {
  if (data?.version !== 1) throw new Error('Unsupported map version');
  data = compileDesign(data);
  const {width, depth, height, terrain, automap, contents, ...metadata} = data;
  const count = width * depth * height;
  if (![width, depth, height].every(n => Number.isSafeInteger(n) && n > 0) ||
      ![terrain, automap, contents].every(p => Array.isArray(p) && p.length === count)) {
    throw new Error('Invalid map dimensions or cell planes');
  }

  const changes = new Map(), questions = new Set(), drained = new Set();
  const terrainListeners = new Set();
  function onTerrainChange(listener) {
    terrainListeners.add(listener);
    return () => terrainListeners.delete(listener);
  }
  function setTerrain(key, word) {
    if (!Number.isInteger(key) || key < 0 || key >= count) throw new RangeError('Outside map');
    const previous = changes.get(key) ?? terrain[key];
    const next = word >>> 0;
    changes.set(key, next);
    if (next !== previous) {
      for (const listener of terrainListeners) listener(key, previous, next);
    }
  }
  function cell(x, y, floor) {
    if (!Number.isInteger(x) || x < 0 || x >= width ||
        !Number.isInteger(y) || y < 0 || y >= depth ||
        !Number.isInteger(floor) || floor < 0 || floor >= height) throw new RangeError('Outside map');
    const key = (floor * depth + y) * width + x;
    const word = changes.get(key) ?? terrain[key];
    return {
      terrain: word, flags: word & 511,
      floorType: word & 1 ? (word >>> 9) & 3 : null,
      blockType: word & 2 ? (word >>> 11) & 63 : null,
      automap: ((automap[key] & (drained.has(key) ? ~2048 : -1)) | (questions.has(key) ? 1024 : 0)) >>> 0,
      contents: contents[key]
    };
  }
  // Rooms share static planes. Machinery and other mission state belong to each deployment.
  return {...structuredClone(metadata), width, depth, height, cell, setTerrain, onTerrainChange, changes, questions, drained};
}

// Keep each terrain row on one line so editor exports produce local, readable diffs.
export function formatLevel(data) {
  const rowWidths = {terrain: data.width, automap: data.width, contents: data.width, signs: 48, horizons: 48};
  const fields = Object.entries(data).map(([name, value]) => {
    let json;
    if (Object.hasOwn(rowWidths, name)) {
      const width = rowWidths[name], rows = [];
      for (let i = 0; i < value.length; i += width) rows.push(value.slice(i, i + width).join(','));
      json = '[\n    ' + rows.join(',\n    ') + '\n  ]';
    } else {
      json = JSON.stringify(value, null, 2).replaceAll('\n', '\n  ');
    }
    return '  ' + JSON.stringify(name) + ': ' + json;
  });
  return '{\n' + fields.join(',\n') + '\n}\n';
}
