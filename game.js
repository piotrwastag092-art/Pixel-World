/* =========================================================
   PIXEL WORLD 1.5 — CORE ENGINE
   God Simulator inspired by WorldBox
   ========================================================= */
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('world');
  const ctx = canvas.getContext('2d');
  const mini = $('miniMap');
  const mctx = mini ? mini.getContext('2d') : null;

  const TILE = 24;

  const TERRAIN = {
    grass: '#57994b',
    water: '#277db0',
    sand: '#cbb36c',
    forest: '#326f43',
    mountain: '#777f87',
    snow: '#d7e5e9',
    road: '#92734f'
  };

  const SEASONS = ['Wiosna', 'Lato', 'Jesień', 'Zima'];
  const WEATHER = ['Słonecznie', 'Pochmurno', 'Deszczowo', 'Wietrznie', 'Burza'];

  // ========== STATE ==========
  let map = [];
  let entities = [];
  let buildings = [];
  let kingdoms = [];
  let world = null;

  let selected = null;
  let currentTool = 'grass';
  let brush = 1;

  let camera = { x: 0, y: 0 };
  let zoom = 1;

  let paused = false;
  let speed = 1;
  let tick = 0;
  let day = 1;
  let hour = 8;
  let year = 1;
  let season = 'Lato';
  let weather = 'Słonecznie';

  let gold = 1000;
  let wood = 250;
  let food = 40;
  let happiness = 100;

  let showGrid = false;
  let drawing = false;
  let panning = false;
  let spaceDown = false;
  let lastPointer = { x: 0, y: 0 };

  let undoStack = [];
  let redoStack = [];
  let toastTimer = 0;
  let animationFrame = 0;

  let worldName = 'Kraina Piotrka';
  let mapWidth = 300;
  let mapHeight = 220;

  // ========== HELPERS ==========
  const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const inside = (x, y) => x >= 0 && y >= 0 && x < mapWidth && y < mapHeight;
  const tileAt = (x, y) => inside(x, y) ? map[y][x] : null;

  function makeTile(type = 'grass') {
    return { type, fire: 0, owner: null };
  }

  function entityAt(x, y) {
    return entities.find(e => e.alive && Math.floor(e.x) === x && Math.floor(e.y) === y) || null;
  }

  function buildingAt(x, y) {
    return buildings.find(b => b.x === x && b.y === y) || null;
  }

  function passable(x, y) {
    if (!inside(x, y)) return false;
    const t = map[y][x];
    if (!t) return false;
    if (['water', 'mountain'].includes(t.type)) return false;
    if (buildingAt(x, y)) return false;
    return true;
  }

  function findLand(x, y, r = 8) {
    for (let i = 0; i < 260; i++) {
      const xx = clamp(x + rand(-r, r), 1, mapWidth - 2);
      const yy = clamp(y + rand(-r, r), 1, mapHeight - 2);
      const t = tileAt(xx, yy);
      if (t && ['grass', 'forest', 'sand', 'road'].includes(t.type) && !entityAt(xx, yy) && !buildingAt(xx, yy)) {
        return { x: xx, y: yy };
      }
    }
    return null;
  }

  // ========== STATE OBJECT (for modules) ==========
  function getState() {
    return {
      map, entities, buildings, kingdoms, world,
      mapWidth, mapHeight, tick, day, hour, year,
      gold, wood, food,
      tileAt, entityAt, buildingAt, passable, findLand, inside,
      addEntity, addBuilding, killEntity, createKingdom,
      emit: notify
    };
  }

  // ========== WORLD GENERATION ==========
  function emptyWorld(w = mapWidth, h = mapHeight) {
    mapWidth = w;
    mapHeight = h;

    map = Array.from({ length: h }, () =>
      Array.from({ length: w }, () => makeTile('water'))
    );

    entities = [];
    buildings = [];
    kingdoms = [];

    day = 1;
    hour = 8;
    year = 1;
    tick = 0;
    season = 'Lato';
    weather = 'Słonecznie';
    gold = 1000;
    wood = 250;
    food = 40;
    happiness = 100;
    selected = null;
    paused = false;

    world = {
      seed: Math.random().toString(36).slice(2, 10),
      created: Date.now(),
      version: 15,
      wars: []
    };
  }

  function noise(x, y) {
    const a = Math.sin(x * 0.115 + Math.cos(y * 0.071) * 2.1) * 0.52;
    const b = Math.cos(y * 0.13 - x * 0.041) * 0.28;
    const c = Math.sin((x + y) * 0.047) * 0.2;
    return a + b + c;
  }

  function continentScore(x, y, c) {
    const dx = (x - c.x) / c.rx;
    const dy = (y - c.y) / c.ry;
    return 1 - Math.sqrt(dx * dx + dy * dy);
  }

  function generateWorld(w = mapWidth, h = mapHeight) {
    w = clamp(Math.floor(w), 100, 900);
    h = Math.max(80, Math.round(w * 0.714));

    emptyWorld(w, h);

    const continents = [
      { x: w * 0.23, y: h * 0.30, rx: w * 0.20, ry: h * 0.30 },
      { x: w * 0.59, y: h * 0.51, rx: w * 0.29, ry: h * 0.37 },
      { x: w * 0.84, y: h * 0.22, rx: w * 0.13, ry: h * 0.19 },
      { x: w * 0.17, y: h * 0.81, rx: w * 0.12, ry: h * 0.15 },
      { x: w * 0.82, y: h * 0.82, rx: w * 0.16, ry: h * 0.13 }
    ];

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let land = -10;
        for (const c of continents) {
          land = Math.max(land, continentScore(x, y, c));
        }
        const n = noise(x * 0.72, y * 0.72);
        const detail = land + n * 0.23;
        let type = 'water';

        if (detail > 0.12) type = 'grass';
        else if (detail > 0.015) type = 'sand';

        if (type === 'grass') {
          const climate = Math.sin(x * 0.035) + Math.cos(y * 0.047);
          if (n > 0.48 && climate > 0.05) type = 'mountain';
          else if (n < -0.18) type = 'forest';
          else if (climate < -0.9) type = 'snow';
        }

        map[y][x] = makeTile(type);
      }
    }

    generateRivers(w, h);
    generateLakes(w, h);
    generateForests(w, h);
    generateStartingCivilization(w, h);
    generateWildlife(w, h);

    camera = { x: 0, y: 0 };
    zoom = 1;
    undoStack = [];
    redoStack = [];

    updateUI();
    render();
    notify(`🌍 Wygenerowano świat ${w} × ${h}!`);
  }

  function generateRivers(w, h) {
    const riverCount = Math.max(3, Math.floor(w / 180));
    for (let river = 0; river < riverCount; river++) {
      let x = Math.floor(w * (0.18 + Math.random() * 0.64));
      const startY = rand(Math.floor(h * 0.08), Math.floor(h * 0.25));
      const endY = rand(Math.floor(h * 0.72), Math.floor(h * 0.94));

      for (let y = startY; y < endY; y++) {
        x += rand(-1, 1);
        x = clamp(x, Math.floor(w * 0.04), Math.floor(w * 0.96));
        const width = Math.random() < 0.12 ? 2 : 1;
        for (let d = -width; d <= width; d++) {
          const t = tileAt(x + d, y);
          if (t && t.type !== 'water') t.type = 'water';
        }
      }
    }
  }

  function generateLakes(w, h) {
    const lakeCount = Math.max(18, Math.floor(w * h / 4500));
    for (let n = 0; n < lakeCount; n++) {
      const cx = rand(5, w - 6);
      const cy = rand(5, h - 6);
      const radius = rand(2, Math.max(3, Math.floor(w / 90)));
      for (let y = cy - radius; y <= cy + radius; y++) {
        for (let x = cx - radius; x <= cx + radius; x++) {
          const t = tileAt(x, y);
          if (!t) continue;
          const distance = (x - cx) * (x - cx) + (y - cy) * (y - cy);
          if (distance < radius * radius && Math.random() > 0.15 && t.type !== 'water') {
            t.type = 'water';
          }
        }
      }
    }
  }

  function generateForests(w, h) {
    const maxTrees = Math.min(6500, Math.floor(w * h * 0.025));
    let trees = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (trees >= maxTrees) return;
        const t = tileAt(x, y);
        if (!t) continue;
        const chance = t.type === 'forest' ? 0.12 : t.type === 'grass' ? 0.018 : 0;
        if (Math.random() < chance) {
          if (addEntity('tree', x, y, { wild: true })) trees++;
        }
      }
    }
  }

  function generateStartingCivilization(w, h) {
    const start = findLand(Math.floor(w * 0.58), Math.floor(h * 0.52), Math.max(15, Math.floor(w * 0.035)));
    if (!start) return;

    const kingdom = createKingdom('Królestwo Świtu');

    for (let i = 0; i < 8; i++) {
      const p = findLand(start.x, start.y, 5);
      if (p) addEntity('human', p.x, p.y, { kingdom: kingdom.id });
    }

    addBuilding('house', start.x, start.y, kingdom.id);
    addBuilding('farm', start.x + 2, start.y, kingdom.id);
    addBuilding('house', start.x - 2, start.y + 1, kingdom.id);
    addBuilding('castle', start.x, start.y - 3, kingdom.id);

    for (let i = 0; i < 5; i++) {
      const p = findLand(start.x + 4, start.y + 3, 7);
      if (p) addEntity('cow', p.x, p.y, {});
    }
  }

  function generateWildlife(w, h) {
    const animalCount = Math.min(180, Math.floor(w * h / 1100));
    for (let i = 0; i < animalCount; i++) {
      const p = findLand(rand(2, w - 3), rand(2, h - 3), Math.max(8, Math.floor(w * 0.025)));
      if (!p) continue;
      const roll = Math.random();
      const type = roll < 0.42 ? 'rabbit' : roll < 0.70 ? 'wolf' : roll < 0.86 ? 'sheep' : 'cow';
      addEntity(type, p.x, p.y, {});
    }
  }

  // ========== KINGDOMS / ENTITIES / BUILDINGS ==========
  function createKingdom(name) {
    const k = {
      id: Math.random().toString(36).slice(2, 9),
      name: name || 'Królestwo',
      color: '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'),
      food: 35,
      morale: 80,
      gold: 25,
      population: 0,
      age: 0,
      relations: {},
      alliances: [],
      wars: [],
      king: null
    };
    kingdoms.push(k);
    return k;
  }

  function addEntity(type, x, y, extra = {}) {
    if (!inside(x, y)) return null;
    if (entityAt(x, y) && type !== 'tree') return null;

    let entity;
    if (window.PixelCreatures && window.PixelCreatures.createCreature) {
      entity = window.PixelCreatures.createCreature(type, x, y, extra);
    } else {
      // fallback
      entity = {
        id: Math.random().toString(36).slice(2, 10),
        type, name: type, x, y, px: x, py: y,
        alive: true, health: 100, maxHealth: 100,
        energy: 100, hunger: 0, age: 0,
        kingdom: extra.kingdom || null,
        role: null, activity: 'bezczynny',
        traits: [], icon: '👤', color: '#ccc',
        animal: ['cow','sheep','wolf','rabbit','dragon'].includes(type),
        plant: type === 'tree'
      };
    }

    entities.push(entity);
    return entity;
  }

  function addBuilding(type, x, y, kingdomId = null) {
    if (!inside(x, y) || buildingAt(x, y)) return null;
    const t = tileAt(x, y);
    if (!t || t.type === 'water' || t.type === 'mountain') return null;

    const b = {
      id: Math.random().toString(36).slice(2, 9),
      type,
      x, y,
      kingdom: kingdomId,
      health: type === 'castle' ? 300 : type === 'house' ? 120 : 80,
      maxHealth: type === 'castle' ? 300 : type === 'house' ? 120 : 80
    };
    buildings.push(b);

    if (t) t.owner = kingdomId;
    return b;
  }

  function killEntity(entity) {
    if (!entity) return;
    entity.alive = false;
    entity.health = 0;
  }

  function cleanDead() {
    entities = entities.filter(e => e.alive);
  }

  // ========== TOOLS ==========
  function setTool(tool) {
    currentTool = tool;
    document.querySelectorAll('.tool').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tool === tool);
    });
  }

  function useTool(x, y) {
    if (!inside(x, y)) return;

    const powers = ['fire','lightning','bomb','heal','meteor','tornado','plague','rain','bless'];
    if (powers.includes(currentTool)) {
      if (window.PixelDisasters) {
        window.PixelDisasters.usePower(getState(), currentTool, x, y);
      }
      render();
      updateUI();
      return;
    }

    const r = brush;
    for (let dy = -r + 1; dy < r; dy++) {
      for (let dx = -r + 1; dx < r; dx++) {
        if (Math.abs(dx) + Math.abs(dy) >= r && r > 1) continue;
        const tx = x + dx;
        const ty = y + dy;
        if (!inside(tx, ty)) continue;

        if (['grass','water','sand','forest','mountain','snow','road'].includes(currentTool)) {
          const t = tileAt(tx, ty);
          if (t) {
            t.type = currentTool;
            t.fire = 0;
          }
        } else if (currentTool === 'erase') {
          const ent = entityAt(tx, ty);
          if (ent) killEntity(ent);
          const b = buildingAt(tx, ty);
          if (b) buildings = buildings.filter(bb => bb.id !== b.id);
        } else if (['human','elf','dwarf','orc','cow','sheep','wolf','rabbit','dragon','tree'].includes(currentTool)) {
          if (!entityAt(tx, ty)) {
            const nearest = nearestKingdom(tx, ty);
            addEntity(currentTool, tx, ty, {
              kingdom: ['human','elf','dwarf','orc'].includes(currentTool) ? (nearest ? nearest.id : null) : null
            });
          }
        } else if (['house','village','castle','farm','barracks','temple','road'].includes(currentTool)) {
          if (currentTool === 'road') {
            const t = tileAt(tx, ty);
            if (t && t.type !== 'water') t.type = 'road';
          } else {
            const nearest = nearestKingdom(tx, ty);
            addBuilding(currentTool === 'village' ? 'house' : currentTool, tx, ty, nearest ? nearest.id : null);
          }
        }
      }
    }
    cleanDead();
    render();
    updateUI();
  }

  function nearestKingdom(x, y) {
    let best = null, bestD = Infinity;
    for (const k of kingdoms) {
      const people = entities.filter(e => e.alive && e.kingdom === k.id);
      for (const p of people) {
        const d = Math.abs(p.x - x) + Math.abs(p.y - y);
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
    }
    return best;
  }

  // ========== HISTORY (UNDO/REDO) ==========
  function saveHistory() {
    const snap = {
      map: map.map(row => row.map(t => ({ ...t }))),
      entities: entities.map(e => ({ ...e })),
      buildings: buildings.map(b => ({ ...b })),
      kingdoms: kingdoms.map(k => ({ ...k })),
      gold, wood, food, day, hour, year, season, weather
    };
    undoStack.push(JSON.stringify(snap));
    if (undoStack.length > 25) undoStack.shift();
    redoStack = [];
  }

  function restoreState(raw) {
    try {
      const s = JSON.parse(raw);
      map = s.map;
      entities = s.entities;
      buildings = s.buildings;
      kingdoms = s.kingdoms;
      gold = s.gold; wood = s.wood; food = s.food;
      day = s.day; hour = s.hour; year = s.year;
      season = s.season; weather = s.weather;
      mapWidth = map[0].length;
      mapHeight = map.length;
      selected = null;
      updateUI();
      render();
    } catch (e) {
      console.error(e);
    }
  }

  function undo() {
    if (!undoStack.length) return;
    const current = JSON.stringify({
      map: map.map(row => row.map(t => ({ ...t }))),
      entities: entities.map(e => ({ ...e })),
      buildings: buildings.map(b => ({ ...b })),
      kingdoms: kingdoms.map(k => ({ ...k })),
      gold, wood, food, day, hour, year, season, weather
    });
    redoStack.push(current);
    restoreState(undoStack.pop());
  }

  function redo() {
    if (!redoStack.length) return;
    const current = JSON.stringify({
      map: map.map(row => row.map(t => ({ ...t }))),
      entities: entities.map(e => ({ ...e })),
      buildings: buildings.map(b => ({ ...b })),
      kingdoms: kingdoms.map(k => ({ ...k })),
      gold, wood, food, day, hour, year, season, weather
    });
    undoStack.push(current);
    restoreState(redoStack.pop());
  }

  // ========== RENDERING ==========
  function screenToTile(sx, sy) {
    const cx = canvas.clientWidth / 2;
    const cy = canvas.clientHeight / 2;
    const tx = Math.floor((sx - cx - camera.x) / (TILE * zoom) + mapWidth / 2);
    const ty = Math.floor((sy - cy - camera.y) / (TILE * zoom) + mapHeight / 2);
    return { x: tx, y: ty };
  }

  function drawWorld() {
    if (window.PixelGraphics && window.PixelGraphics.drawScene) {
      window.PixelGraphics.drawScene({
        canvas, ctx, map, entities, buildings, kingdoms,
        mapWidth, mapHeight, camera, zoom, TILE,
        animationFrame, showGrid, selected,
        day, hour, season, weather
      });
    } else {
      // Fallback simple renderer
      ctx.fillStyle = '#0a1628';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const viewW = Math.ceil(canvas.clientWidth / (TILE * zoom)) + 2;
      const viewH = Math.ceil(canvas.clientHeight / (TILE * zoom)) + 2;
      const startX = Math.floor(mapWidth / 2 - camera.x / (TILE * zoom) - viewW / 2);
      const startY = Math.floor(mapHeight / 2 - camera.y / (TILE * zoom) - viewH / 2);

      for (let y = startY; y < startY + viewH; y++) {
        for (let x = startX; x < startX + viewW; x++) {
          if (!inside(x, y)) continue;
          const t = map[y][x];
          const sx = canvas.clientWidth / 2 + camera.x + (x - mapWidth / 2) * TILE * zoom;
          const sy = canvas.clientHeight / 2 + camera.y + (y - mapHeight / 2) * TILE * zoom;
          ctx.fillStyle = TERRAIN[t.type] || '#444';
          ctx.fillRect(sx, sy, TILE * zoom + 0.5, TILE * zoom + 0.5);

          if (t.fire > 0) {
            ctx.fillStyle = `rgba(255,80,0,${0.4 + Math.random() * 0.4})`;
            ctx.fillRect(sx, sy, TILE * zoom, TILE * zoom);
          }
        }
      }

      for (const e of entities) {
        if (!e.alive) continue;
        const sx = canvas.clientWidth / 2 + camera.x + (e.x - mapWidth / 2) * TILE * zoom;
        const sy = canvas.clientHeight / 2 + camera.y + (e.y - mapHeight / 2) * TILE * zoom;
        ctx.font = `${Math.max(10, 14 * zoom)}px serif`;
        ctx.textAlign = 'center';
        ctx.fillText(e.icon || '👤', sx + TILE * zoom / 2, sy + TILE * zoom * 0.7);
      }

      for (const b of buildings) {
        const sx = canvas.clientWidth / 2 + camera.x + (b.x - mapWidth / 2) * TILE * zoom;
        const sy = canvas.clientHeight / 2 + camera.y + (b.y - mapHeight / 2) * TILE * zoom;
        const icons = { house: '🏠', castle: '🏰', farm: '🌾', barracks: '⚔️', temple: '⛪' };
        ctx.font = `${Math.max(12, 16 * zoom)}px serif`;
        ctx.textAlign = 'center';
        ctx.fillText(icons[b.type] || '🏠', sx + TILE * zoom / 2, sy + TILE * zoom * 0.7);
      }
    }
  }

  function drawMiniMap() {
    if (!mctx || !mini) return;
    const mw = mini.width;
    const mh = mini.height;
    mctx.fillStyle = '#071018';
    mctx.fillRect(0, 0, mw, mh);

    const sx = mw / mapWidth;
    const sy = mh / mapHeight;

    for (let y = 0; y < mapHeight; y += 2) {
      for (let x = 0; x < mapWidth; x += 2) {
        const t = map[y][x];
        if (!t) continue;
        mctx.fillStyle = TERRAIN[t.type] || '#333';
        mctx.fillRect(x * sx, y * sy, sx * 2 + 0.5, sy * 2 + 0.5);
      }
    }

    // Kingdoms
    for (const e of entities) {
      if (!e.alive || !e.kingdom) continue;
      const k = kingdoms.find(kk => kk.id === e.kingdom);
      if (k) {
        mctx.fillStyle = k.color;
        mctx.fillRect(e.x * sx, e.y * sy, 2, 2);
      }
    }
  }

  function render() {
    drawWorld();
    drawMiniMap();
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render();
  }

  // ========== UI ==========
  function notify(message) {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
  }

  function updateUI() {
    const pop = entities.filter(e => e.alive && !e.animal && !e.plant).length;
    const liveKingdoms = kingdoms.filter(k => entities.some(e => e.alive && e.kingdom === k.id));

    if ($('gold')) $('gold').textContent = Math.floor(gold).toLocaleString('pl');
    if ($('wood')) $('wood').textContent = Math.floor(wood).toLocaleString('pl');
    if ($('food')) $('food').textContent = Math.floor(food).toLocaleString('pl');
    if ($('population')) $('population').textContent = pop;
    if ($('kingdoms')) $('kingdoms').textContent = liveKingdoms.length;

    if ($('dateLabel')) $('dateLabel').textContent = `Dzień ${day} · ${String(hour).padStart(2, '0')}:00`;
    if ($('temperature')) {
      const temp = season === 'Zima' ? rand(-5, 8) : season === 'Lato' ? rand(18, 32) : rand(8, 20);
      $('temperature').textContent = temp + '°C';
    }
    if ($('weatherIcon')) {
      const icons = { 'Słonecznie': '☀️', 'Pochmurno': '⛅', 'Deszczowo': '🌧️', 'Wietrznie': '💨', 'Burza': '⛈️' };
      $('weatherIcon').textContent = icons[weather] || '☀️';
    }
    if ($('worldNameLabel')) $('worldNameLabel').textContent = worldName;
    if ($('mapSizeLabel')) $('mapSizeLabel').textContent = `${mapWidth} × ${mapHeight}`;
    if ($('worldAgeLabel')) $('worldAgeLabel').textContent = year;
    if ($('seasonLabel')) $('seasonLabel').textContent = season;

    // Kingdom list
    const list = $('kingdomList');
    if (list) {
      list.innerHTML = liveKingdoms.map(k => {
        const p = entities.filter(e => e.alive && e.kingdom === k.id).length;
        return `<div class="kingdom-item" style="border-left:3px solid ${k.color}">
          <b>${k.name}</b> · ${p} os. · 🍖 ${Math.floor(k.food || 0)}
        </div>`;
      }).join('') || '<div class="muted">Brak królestw</div>';
    }

    updateSelected();
  }

  function updateSelected() {
    const box = $('selectedInfo');
    if (!box) return;

    if (!selected) {
      box.innerHTML = 'Kliknij jednostkę lub budynek';
      return;
    }

    if (selected.entity) {
      const e = selected.entity;
      const traits = window.PixelCreatures ? window.PixelCreatures.describeTraits(e) : '—';
      box.innerHTML = `
        <div style="font-size:1.4rem">${e.icon || '👤'} <b>${e.name}</b></div>
        <div>Typ: ${e.type}</div>
        <div>HP: ${Math.floor(e.health)}/${e.maxHealth}</div>
        <div>Wiek: ${e.age || 0}</div>
        <div>Rola: ${e.role || '—'}</div>
        <div>Aktywność: ${e.activity || '—'}</div>
        <div>Traits: ${traits}</div>
        ${e.kingdom ? `<div>Królestwo: ${kingdoms.find(k => k.id === e.kingdom)?.name || '—'}</div>` : ''}
      `;
    } else if (selected.building) {
      const b = selected.building;
      box.innerHTML = `
        <div style="font-size:1.3rem">${b.type === 'castle' ? '🏰' : b.type === 'farm' ? '🌾' : '🏠'} <b>${b.type}</b></div>
        <div>HP: ${b.health}/${b.maxHealth}</div>
        ${b.kingdom ? `<div>Królestwo: ${kingdoms.find(k => k.id === b.kingdom)?.name || '—'}</div>` : ''}
      `;
    }
  }

  function selectAt(x, y) {
    const ent = entityAt(x, y);
    const bld = buildingAt(x, y);
    if (ent) selected = { entity: ent };
    else if (bld) selected = { building: bld };
    else selected = null;
    updateSelected();
    render();
  }

  // ========== SIMULATION ==========
  function spreadFire() {
    for (let y = 0; y < mapHeight; y++) {
      for (let x = 0; x < mapWidth; x++) {
        const t = map[y][x];
        if (!t || t.fire <= 0) continue;

        t.fire--;
        if (t.fire <= 0) {
          if (t.type === 'forest') t.type = 'grass';
          continue;
        }

        // Spread
        if (Math.random() < 0.08) {
          const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
          const [dx, dy] = dirs[rand(0, 3)];
          const nt = tileAt(x + dx, y + dy);
          if (nt && ['grass', 'forest'].includes(nt.type) && nt.fire <= 0) {
            nt.fire = 25 + rand(0, 20);
          }
        }

        // Damage entities
        const e = entityAt(x, y);
        if (e && e.alive && !e.plant) {
          e.health -= 3;
          if (e.health <= 0) killEntity(e);
        }
      }
    }
  }

  function simulationStep() {
    if (paused) return;

    tick++;
    hour++;
    if (hour >= 24) {
      hour = 0;
      day++;
      if (day % 30 === 0) {
        year++;
        season = SEASONS[(SEASONS.indexOf(season) + 1) % 4];
      }
      // Daily systems
      if (window.PixelLife && window.PixelLife.daily) {
        window.PixelLife.daily(getState());
      }
      // Weather change
      if (Math.random() < 0.3) weather = WEATHER[rand(0, WEATHER.length - 1)];
    }

    // Fire
    if (tick % 2 === 0) spreadFire();

    // Life systems
    if (window.PixelLife && window.PixelLife.step) {
      window.PixelLife.step(getState());
    }

    // Global food from farms
    if (tick % 15 === 0) {
      const farms = buildings.filter(b => b.type === 'farm').length;
      food += farms * 0.8;
      gold += kingdoms.length * 0.15;
    }

    cleanDead();

    if (tick % 8 === 0) updateUI();
  }

  // ========== INPUT ==========
  function onPointerDown(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    lastPointer = { x: sx, y: sy };

    if (e.button === 1 || e.button === 2 || spaceDown) {
      panning = true;
      return;
    }

    drawing = true;
    saveHistory();
    const tile = screenToTile(sx, sy);
    if (e.shiftKey) {
      selectAt(tile.x, tile.y);
    } else {
      useTool(tile.x, tile.y);
    }
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (panning) {
      camera.x += sx - lastPointer.x;
      camera.y += sy - lastPointer.y;
      lastPointer = { x: sx, y: sy };
      render();
      return;
    }

    if (drawing) {
      const tile = screenToTile(sx, sy);
      useTool(tile.x, tile.y);
    }
    lastPointer = { x: sx, y: sy };
  }

  function onPointerUp() {
    drawing = false;
    panning = false;
  }

  function onWheel(e) {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    zoom = clamp(zoom * delta, 0.25, 3.5);
    render();
  }

  // ========== SAVE / LOAD ==========
  function saveGame() {
    const data = {
      version: 15,
      worldName, mapWidth, mapHeight,
      map, entities, buildings, kingdoms, world,
      gold, wood, food, day, hour, year, season, weather, tick
    };
    localStorage.setItem('pixelworld_save', JSON.stringify(data));
    notify('💾 Świat zapisany!');
  }

  function loadGame() {
    const raw = localStorage.getItem('pixelworld_save');
    if (!raw) {
      notify('Brak zapisu');
      return;
    }
    try {
      const data = JSON.parse(raw);
      worldName = data.worldName || worldName;
      mapWidth = data.mapWidth;
      mapHeight = data.mapHeight;
      map = data.map;
      entities = data.entities || [];
      buildings = data.buildings || [];
      kingdoms = data.kingdoms || [];
      world = data.world || { wars: [] };
      gold = data.gold ?? 1000;
      wood = data.wood ?? 250;
      food = data.food ?? 40;
      day = data.day || 1;
      hour = data.hour || 8;
      year = data.year || 1;
      season = data.season || 'Lato';
      weather = data.weather || 'Słonecznie';
      tick = data.tick || 0;
      selected = null;
      updateUI();
      render();
      notify('📂 Świat wczytany!');
      $('welcome')?.classList.add('hidden');
    } catch (e) {
      console.error(e);
      notify('Błąd wczytywania');
    }
  }

  function exportGame() {
    const data = {
      version: 15, worldName, mapWidth, mapHeight,
      map, entities, buildings, kingdoms, world,
      gold, wood, food, day, hour, year, season, weather, tick
    };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (worldName || 'pixelworld') + '.json';
    a.click();
    notify('⬇ Eksport gotowy');
  }

  // ========== INIT ==========
  function bindUI() {
    // Tools
    document.querySelectorAll('.tool').forEach(btn => {
      btn.addEventListener('click', () => setTool(btn.dataset.tool));
    });

    const brushInput = $('brushSize');
    if (brushInput) {
      brushInput.addEventListener('input', () => {
        brush = parseInt(brushInput.value, 10);
        if ($('brushValue')) $('brushValue').textContent = brush;
      });
    }

    $('randomWorld')?.addEventListener('click', () => {
      const size = parseInt($('worldSize')?.value || '300', 10);
      generateWorld(size);
    });

    $('pauseBtn')?.addEventListener('click', () => {
      paused = !paused;
      $('pauseBtn').textContent = paused ? '▶' : 'Ⅱ';
    });

    $('speedBtn')?.addEventListener('click', () => {
      speed = speed === 1 ? 2 : speed === 2 ? 4 : speed === 4 ? 8 : 1;
      $('speedBtn').textContent = '▶ x' + speed;
    });

    $('stepBtn')?.addEventListener('click', () => {
      const wasPaused = paused;
      paused = false;
      simulationStep();
      paused = wasPaused;
      render();
      updateUI();
    });

    $('undoBtn')?.addEventListener('click', undo);
    $('redoBtn')?.addEventListener('click', redo);
    $('saveBtn')?.addEventListener('click', saveGame);
    $('loadBtn')?.addEventListener('click', loadGame);
    $('exportBtn')?.addEventListener('click', exportGame);

    $('createWorldBtn')?.addEventListener('click', () => {
      worldName = $('newWorldName')?.value || 'Nowy Świat';
      const size = parseInt($('worldSize')?.value || '300', 10);
      generateWorld(size);
      $('welcome')?.classList.add('hidden');
    });

    $('continueBtn')?.addEventListener('click', () => {
      loadGame();
    });

    $('settingsBtn')?.addEventListener('click', () => {
      $('settingsModal')?.classList.remove('hidden');
    });
    $('closeSettings')?.addEventListener('click', () => {
      $('settingsModal')?.classList.add('hidden');
    });
    $('applySettings')?.addEventListener('click', () => {
      speed = parseInt($('simSpeed')?.value || '1', 10);
      showGrid = $('showGrid')?.value === 'true';
      $('settingsModal')?.classList.add('hidden');
      notify('Ustawienia zapisane');
    });

    // Canvas events
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    window.addEventListener('keydown', e => {
      if (e.code === 'Space') spaceDown = true;
      if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undo(); }
      if (e.code === 'KeyY' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); redo(); }
    });
    window.addEventListener('keyup', e => {
      if (e.code === 'Space') spaceDown = false;
    });

    window.addEventListener('resize', resize);
  }

  function loop(ts) {
    animationFrame++;
    for (let i = 0; i < speed; i++) {
      simulationStep();
    }
    render();
    requestAnimationFrame(loop);
  }

  function init() {
    bindUI();
    resize();

    // Setup world size select if empty
    const sel = $('worldSize');
    if (sel && sel.options.length < 4) {
      sel.innerHTML = `
        <option value="180">Mały · 180 × 130</option>
        <option value="300" selected>Średni · 300 × 220</option>
        <option value="500">Duży · 500 × 360</option>
        <option value="700">Ogromny · 700 × 500</option>
      `;
    }

    // Start with empty / welcome
    emptyWorld(300, 220);
    updateUI();
    requestAnimationFrame(loop);
  }

  // Start
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
