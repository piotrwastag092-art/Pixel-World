/* =========================================================
   PIXEL WORLD 1.5 — PROCEDURAL PIXEL-ART RENDERER
   ========================================================= */
(() => {
  'use strict';

  const BASE = {
    grass: ['#4b8f43', '#5ea84b', '#78b95b', '#3d7a38'],
    water: ['#1b6799', '#247eae', '#3799c5', '#15608a'],
    sand:  ['#c5a45f', '#d7b973', '#e8d18c', '#b8954a'],
    forest:['#28633e', '#347c46', '#4b9651', '#1e4d30'],
    mountain:['#667582', '#8996a1', '#b0b8bd', '#4d5c6b'],
    snow:  ['#bfd6df', '#e3edf0', '#f4f8f6', '#a8c4d0'],
    road:  ['#8b6845', '#a47b4e', '#c19b67', '#6e5235']
  };

  const hash = (x, y, n = 0) => {
    let v = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ Math.imul(n + 1442695041, 3266489917);
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967295;
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function rect(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }

  function poly(ctx, points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.closePath();
    ctx.fill();
  }

  function tilePoint(x, y, state) {
    const TILE = state.TILE || 24;
    return {
      x: state.canvas.clientWidth / 2 + state.camera.x + (x * TILE - state.mapWidth * TILE / 2 + TILE / 2) * state.zoom,
      y: state.canvas.clientHeight / 2 + state.camera.y + (y * TILE - state.mapHeight * TILE / 2 + TILE / 2) * state.zoom
    };
  }

  function tileAt(state, x, y) {
    return x >= 0 && y >= 0 && x < state.mapWidth && y < state.mapHeight ? state.map[y][x] : null;
  }

  function terrainBase(type, x, y) {
    const pal = BASE[type] || BASE.grass;
    return pal[Math.floor(hash(x, y, 1) * pal.length)];
  }

  // --- Texture helpers ---
  function grassTexture(ctx, x, y, p, s, z) {
    for (let i = 0; i < 7; i++) {
      const r = hash(x, y, i + 10);
      const px = p.x - s * 0.42 + r * s * 0.84;
      const py = p.y - s * 0.40 + hash(x, y, i + 30) * s * 0.80;
      const size = (1 + Math.floor(r * 2)) * z;
      const color = r > 0.72 ? '#a1cf65' : r > 0.4 ? '#397d3e' : '#c6da73';
      rect(ctx, px, py, size, size, color);
    }
    if (hash(x, y, 88) > 0.82) {
      const fx = p.x + (hash(x, y, 89) - 0.5) * s * 0.45;
      const fy = p.y + (hash(x, y, 90) - 0.5) * s * 0.45;
      rect(ctx, fx, fy, 2 * z, 2 * z, '#f3d87b');
    }
  }

  function waterTexture(ctx, x, y, p, s, z, state) {
    const phase = (state.animationFrame || 0) * 0.04;
    for (let i = 0; i < 4; i++) {
      const rx = hash(x, y, i + 111);
      const ry = hash(x, y, i + 151);
      const xx = p.x - s * 0.36 + ((rx * s * 0.72 + phase * s * 0.14) % (s * 0.72));
      const yy = p.y - s * 0.36 + ry * s * 0.72;
      const ww = (2 + hash(x, y, i + 191) * 4) * z;
      rect(ctx, xx, yy, ww, Math.max(1, z), i % 2 ? '#7bd3df88' : '#9be5e866');
    }
  }

  function mountainTexture(ctx, p, s, z, x, y) {
    poly(ctx, [
      [p.x - s * 0.48, p.y + s * 0.30],
      [p.x - s * 0.23, p.y - s * 0.39],
      [p.x + s * 0.02, p.y - s * 0.48],
      [p.x + s * 0.39, p.y + s * 0.28]
    ], '#4d5c6b');

    poly(ctx, [
      [p.x - s * 0.20, p.y - s * 0.31],
      [p.x + s * 0.02, p.y - s * 0.48],
      [p.x + s * 0.18, p.y - s * 0.18],
      [p.x + s * 0.06, p.y - s * 0.04]
    ], '#cbd2d3');

    poly(ctx, [
      [p.x + s * 0.02, p.y - s * 0.48],
      [p.x + s * 0.39, p.y + s * 0.28],
      [p.x + s * 0.02, p.y + s * 0.08]
    ], '#71818e');

    if (hash(x, y, 301) > 0.55) {
      rect(ctx, p.x - s * 0.12, p.y - s * 0.42, s * 0.18, s * 0.12, '#eef0e9');
    }
  }

  function forestTexture(ctx, x, y, p, s, z) {
    // Darker base
    rect(ctx, p.x - s * 0.45, p.y - s * 0.45, s * 0.9, s * 0.9, '#1e4d30');
    // Tree shapes
    for (let i = 0; i < 3; i++) {
      const hx = p.x + (hash(x, y, 40 + i) - 0.5) * s * 0.5;
      const hy = p.y + (hash(x, y, 50 + i) - 0.5) * s * 0.35;
      rect(ctx, hx - 2 * z, hy, 4 * z, 8 * z, '#5c4033');
      rect(ctx, hx - 6 * z, hy - 8 * z, 12 * z, 10 * z, hash(x, y, 60 + i) > 0.5 ? '#2d6a4f' : '#40916c');
    }
  }

  function edgeWater(ctx, x, y, p, s, state) {
    const dirs = [[-1, 0, 'left'], [1, 0, 'right'], [0, -1, 'top'], [0, 1, 'bottom']];
    for (const [dx, dy, side] of dirs) {
      const n = tileAt(state, x + dx, y + dy);
      if (!n || n.type === 'water') continue;
      const c = n.type === 'sand' ? '#f1d99a' : '#d6d28a';
      if (side === 'left')  rect(ctx, p.x - s / 2, p.y - s / 2, s * 0.09, s, c);
      if (side === 'right') rect(ctx, p.x + s * 0.41, p.y - s / 2, s * 0.09, s, c);
      if (side === 'top')   rect(ctx, p.x - s / 2, p.y - s / 2, s, s * 0.08, c);
      if (side === 'bottom')rect(ctx, p.x - s / 2, p.y + s * 0.42, s, s * 0.08, c);
    }
  }

  function drawFire(ctx, p, s, z, intensity) {
    const h = s * (0.4 + intensity * 0.01);
    rect(ctx, p.x - s * 0.15, p.y - h * 0.3, s * 0.3, h, '#ff6b00');
    rect(ctx, p.x - s * 0.08, p.y - h * 0.55, s * 0.16, h * 0.5, '#ffcc00');
    if (Math.random() > 0.5) {
      rect(ctx, p.x + s * 0.05, p.y - h * 0.7, s * 0.1, h * 0.3, '#fff3b0');
    }
  }

  function drawEntity(ctx, e, p, s, z) {
    const icon = e.icon || '👤';
    const fontSize = Math.max(10, Math.round(s * 0.75 * (e.size || 1)));
    ctx.font = `${fontSize}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillText(icon, p.x + 1, p.y + s * 0.15 + 1);

    // Main
    ctx.fillStyle = '#fff';
    ctx.fillText(icon, p.x, p.y + s * 0.1);

    // Health bar for damaged units
    if (e.health < e.maxHealth && e.maxHealth > 0 && !e.plant) {
      const ratio = clamp(e.health / e.maxHealth, 0, 1);
      const bw = s * 0.7;
      rect(ctx, p.x - bw / 2, p.y - s * 0.55, bw, 3 * z, '#222');
      rect(ctx, p.x - bw / 2, p.y - s * 0.55, bw * ratio, 3 * z, ratio > 0.5 ? '#4caf50' : ratio > 0.25 ? '#ff9800' : '#f44336');
    }

    // Infection indicator
    if (e.infected > 0) {
      rect(ctx, p.x + s * 0.25, p.y - s * 0.35, 4 * z, 4 * z, '#9c27b0');
    }
  }

  function drawBuilding(ctx, b, p, s, z) {
    const icons = {
      house: '🏠',
      castle: '🏰',
      farm: '🌾',
      barracks: '⚔️',
      temple: '⛪',
      village: '🏘️'
    };
    const icon = icons[b.type] || '🏠';
    const fontSize = Math.max(12, Math.round(s * 0.85));
    ctx.font = `${fontSize}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillText(icon, p.x + 1, p.y + 1);
    ctx.fillStyle = '#fff';
    ctx.fillText(icon, p.x, p.y);
  }

  function drawScene(state) {
    const { canvas, ctx, map, entities, buildings, mapWidth, mapHeight, camera, zoom, TILE, animationFrame, showGrid, selected } = state;
    if (!ctx || !map || !map.length) return;

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;

    // Background
    ctx.fillStyle = '#06101c';
    ctx.fillRect(0, 0, w, h);

    const viewW = Math.ceil(w / (TILE * zoom)) + 4;
    const viewH = Math.ceil(h / (TILE * zoom)) + 4;
    const startX = Math.floor(mapWidth / 2 - camera.x / (TILE * zoom) - viewW / 2);
    const startY = Math.floor(mapHeight / 2 - camera.y / (TILE * zoom) - viewH / 2);

    // Tiles
    for (let y = startY; y < startY + viewH; y++) {
      for (let x = startX; x < startX + viewW; x++) {
        if (x < 0 || y < 0 || x >= mapWidth || y >= mapHeight) continue;
        const t = map[y][x];
        if (!t) continue;

        const p = tilePoint(x, y, state);
        const s = TILE * zoom;

        // Base color
        ctx.fillStyle = terrainBase(t.type, x, y);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s + 0.5, s + 0.5);

        // Textures
        if (t.type === 'grass') grassTexture(ctx, x, y, p, s, zoom);
        else if (t.type === 'water') {
          waterTexture(ctx, x, y, p, s, zoom, state);
          edgeWater(ctx, x, y, p, s, state);
        }
        else if (t.type === 'mountain') mountainTexture(ctx, p, s, zoom, x, y);
        else if (t.type === 'forest') forestTexture(ctx, x, y, p, s, zoom);
        else if (t.type === 'sand') {
          for (let i = 0; i < 4; i++) {
            const r = hash(x, y, 200 + i);
            rect(ctx, p.x - s * 0.3 + r * s * 0.6, p.y - s * 0.3 + hash(x, y, 210 + i) * s * 0.6, 2 * zoom, 2 * zoom, '#f0e0a0');
          }
        }

        // Fire
        if (t.fire > 0) {
          drawFire(ctx, p, s, zoom, t.fire);
        }

        // Grid
        if (showGrid && zoom > 0.6) {
          ctx.strokeStyle = 'rgba(255,255,255,0.06)';
          ctx.lineWidth = 1;
          ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
        }
      }
    }

    // Buildings
    for (const b of buildings) {
      if (b.x < startX - 1 || b.x > startX + viewW + 1 || b.y < startY - 1 || b.y > startY + viewH + 1) continue;
      const p = tilePoint(b.x, b.y, state);
      const s = TILE * zoom;
      drawBuilding(ctx, b, p, s, zoom);
    }

    // Entities
    for (const e of entities) {
      if (!e.alive) continue;
      const ex = e.px !== undefined ? e.px : e.x;
      const ey = e.py !== undefined ? e.py : e.y;
      if (ex < startX - 1 || ex > startX + viewW + 1 || ey < startY - 1 || ey > startY + viewH + 1) continue;
      const p = tilePoint(ex, ey, state);
      const s = TILE * zoom;
      drawEntity(ctx, e, p, s, zoom);
    }

    // Selection highlight
    if (selected) {
      const target = selected.entity || selected.building;
      if (target) {
        const p = tilePoint(target.x, target.y, state);
        const s = TILE * zoom;
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x - s / 2 - 2, p.y - s / 2 - 2, s + 4, s + 4);
      }
    }
  }

  window.PixelGraphics = { drawScene };
})();
