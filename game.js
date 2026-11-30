
(() => {
'use strict';

/* =========================================================
   PIXEL WORLD 1.2 — EXPANDED WORLD ENGINE
   Duże kontynenty, wyspy, rzeki, wydajniejsza minimapa.
   ========================================================= */

const $ = id => document.getElementById(id);
const canvas = $('world');
const ctx = canvas.getContext('2d');
const mini = $('miniMap');
const mctx = mini.getContext('2d');

const TILE = 24;

const TERRAIN = {
  grass:'#57994b',
  water:'#277db0',
  sand:'#cbb36c',
  forest:'#326f43',
  mountain:'#777f87',
  snow:'#d7e5e9',
  road:'#92734f'
};

const SEASONS = ['Wiosna','Lato','Jesień','Zima'];
const WEATHER = ['Słonecznie','Pochmurno','Deszczowo','Wietrznie'];

const NAMES = [
  'Aldor','Mira','Borin','Lina','Tomas','Eryk',
  'Nela','Oskar','Runa','Marek','Ivar','Zora',
  'Kamil','Elin','Dorian','Maja','Niko','Lara',
  'Arven','Selia','Torin','Elandra','Rurik','Veya'
];

const SPECIES = {
  human:{icon:'👤',color:'#f0c49b',food:1,hostile:false},
  cow:{icon:'🐄',color:'#eee6d4',food:0,hostile:false},
  sheep:{icon:'🐑',color:'#e9e7dc',food:0,hostile:false},
  wolf:{icon:'🐺',color:'#8d929c',food:0,hostile:true},
  rabbit:{icon:'🐇',color:'#d7c6ad',food:0,hostile:false}
};

let world = null;
let map = [];
let entities = [];
let buildings = [];
let kingdoms = [];

let selected = null;
let currentTool = 'grass';
let brush = 1;

let camera = {x:0,y:0};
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
let happiness = 100;

let showGrid = false;
let drawing = false;
let panning = false;
let spaceDown = false;

let lastPointer = {x:0,y:0};

let undoStack = [];
let redoStack = [];

let toastTimer = 0;
let animationFrame = 0;

let worldName = 'Kraina Piotrka';
let mapWidth = 300;
let mapHeight = 220;

const rand = (a,b) =>
  Math.floor(Math.random()*(b-a+1))+a;

const clamp = (v,a,b) =>
  Math.max(a,Math.min(b,v));

const inside = (x,y) =>
  x>=0 && y>=0 && x<mapWidth && y<mapHeight;

const tileAt = (x,y) =>
  inside(x,y) ? map[y][x] : null;


/* =========================================================
   ROZMIARY ŚWIATA
   ========================================================= */

function setupWorldSizes() {
  const select = $('worldSize');
  if (!select) return;

  select.innerHTML = `
    <option value="180">Mały · 180 × 130</option>
    <option value="300" selected>Średni · 300 × 220</option>
    <option value="500">Duży · 500 × 360</option>
    <option value="700">Ogromny · 700 × 500</option>
  `;
}


/* =========================================================
   PODSTAWOWE DANE ŚWIATA
   ========================================================= */

function makeTile(type='grass') {
  return {
    type,
    fire:0,
    owner:null
  };
}

function emptyWorld(w=mapWidth,h=mapHeight) {
  mapWidth = w;
  mapHeight = h;

  map = Array.from(
    {length:h},
    () => Array.from(
      {length:w},
      () => makeTile('water')
    )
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
  happiness = 100;

  selected = null;
  paused = false;

  world = {
    seed:Math.random().toString(36).slice(2,10),
    created:Date.now(),
    version:12
  };
}


/* =========================================================
   GENERATOR TERENU
   ========================================================= */

function noise(x,y) {
  const a = Math.sin(x*.115 + Math.cos(y*.071)*2.1)*.52;
  const b = Math.cos(y*.13 - x*.041)*.28;
  const c = Math.sin((x+y)*.047)*.2;

  return a+b+c;
}

function continentScore(x,y,c) {
  const dx = (x-c.x)/c.rx;
  const dy = (y-c.y)/c.ry;

  return 1-Math.sqrt(dx*dx+dy*dy);
}

function generateWorld(w=mapWidth,h=mapHeight) {
  w = clamp(Math.floor(w),100,900);
  h = Math.max(80,Math.round(w*.714));

  emptyWorld(w,h);

  /*
    Kilka kontynentów o różnych kształtach.
    Współrzędne są proporcjonalne do rozmiaru mapy,
    więc generator działa również dla ogromnych światów.
  */

  const continents = [
    {x:w*.23,y:h*.30,rx:w*.20,ry:h*.30},
    {x:w*.59,y:h*.51,rx:w*.29,ry:h*.37},
    {x:w*.84,y:h*.22,rx:w*.13,ry:h*.19},
    {x:w*.17,y:h*.81,rx:w*.12,ry:h*.15},
    {x:w*.82,y:h*.82,rx:w*.16,ry:h*.13}
  ];

  for(let y=0;y<h;y++) {
    for(let x=0;x<w;x++) {

      let land = -10;

      for(const c of continents) {
        land = Math.max(
          land,
          continentScore(x,y,c)
        );
      }

      const n = noise(x*.72,y*.72);
      const detail = land+n*.23;

      let type = 'water';

      if(detail>.12) type='grass';
      else if(detail>.015) type='sand';

      if(type==='grass') {
        const climate =
          Math.sin(x*.035)+Math.cos(y*.047);

        if(n>.48 && climate>.05) {
          type='mountain';
        } else if(n<-.18) {
          type='forest';
        } else if(climate<-.9) {
          type='snow';
        }
      }

      map[y][x] = makeTile(type);
    }
  }

  generateRivers(w,h);
  generateLakes(w,h);
  generateForests(w,h);
  generateStartingCivilization(w,h);
  generateWildlife(w,h);

  camera = {x:0,y:0};
  zoom = 1;

  undoStack = [];
  redoStack = [];

  updateUI();
  render();

  notify(
    `🌍 Wygenerowano świat ${w} × ${h}!`
  );
}


/* =========================================================
   RZEKI
   ========================================================= */

function generateRivers(w,h) {

  const riverCount = Math.max(
    3,
    Math.floor(w/180)
  );

  for(let river=0;river<riverCount;river++) {

    let x = Math.floor(
      w*(.18+Math.random()*.64)
    );

    const startY = rand(
      Math.floor(h*.08),
      Math.floor(h*.25)
    );

    const endY = rand(
      Math.floor(h*.72),
      Math.floor(h*.94)
    );

    for(let y=startY;y<endY;y++) {

      x += rand(-1,1);

      x = clamp(
        x,
        Math.floor(w*.04),
        Math.floor(w*.96)
      );

      const width = Math.random()<.12 ? 2 : 1;

      for(let d=-width;d<=width;d++) {
        const t = tileAt(x+d,y);

        if(t && t.type!=='water') {
          t.type='water';
        }
      }
    }
  }
}


/* =========================================================
   JEZIORA I MAŁE WYSPY
   ========================================================= */

function generateLakes(w,h) {

  const lakeCount = Math.max(
    18,
    Math.floor(w*h/4500)
  );

  for(let n=0;n<lakeCount;n++) {

    const cx = rand(5,w-6);
    const cy = rand(5,h-6);
    const radius = rand(2,Math.max(3,Math.floor(w/90)));

    for(let y=cy-radius;y<=cy+radius;y++) {
      for(let x=cx-radius;x<=cx+radius;x++) {

        const t = tileAt(x,y);
        if(!t) continue;

        const distance =
          (x-cx)*(x-cx)+(y-cy)*(y-cy);

        if(
          distance<radius*radius &&
          Math.random()>.15 &&
          t.type!=='water'
        ) {
          t.type='water';
        }
      }
    }
  }
}


/* =========================================================
   LASY I DRZEWA
   ========================================================= */

function generateForests(w,h) {

  const maxTrees = Math.min(
    6500,
    Math.floor(w*h*.025)
  );

  let trees = 0;

  for(let y=0;y<h;y++) {
    for(let x=0;x<w;x++) {

      if(trees>=maxTrees) return;

      const t = tileAt(x,y);
      if(!t) continue;

      const chance =
        t.type==='forest' ? .12 :
        t.type==='grass' ? .018 :
        0;

      if(Math.random()<chance) {
        if(addEntity('tree',x,y,{wild:true})) {
          trees++;
        }
      }
    }
  }
}


/* =========================================================
   STARTOWA CYWILIZACJA
   ========================================================= */

function generateStartingCivilization(w,h) {

  const start = findLand(
    Math.floor(w*.58),
    Math.floor(h*.52),
    Math.max(15,Math.floor(w*.035))
  );

  if(!start) return;

  const kingdom = createKingdom('Królestwo Świtu');

  for(let i=0;i<7;i++) {
    const p = findLand(start.x,start.y,5);

    if(p) {
      addEntity('human',p.x,p.y,{
        kingdom:kingdom.id
      });
    }
  }

  addBuilding(
    'house',
    start.x,
    start.y,
    kingdom.id
  );

  addBuilding(
    'farm',
    start.x+2,
    start.y,
    kingdom.id
  );

  addBuilding(
    'house',
    start.x-2,
    start.y+1,
    kingdom.id
  );

  addBuilding(
    'castle',
    start.x,
    start.y-3,
    kingdom.id
  );

  for(let i=0;i<5;i++) {
    const p = findLand(start.x+4,start.y+3,7);

    if(p) addEntity('cow',p.x,p.y,{});
  }
}


/* =========================================================
   DZIKIE ZWIERZĘTA
   ========================================================= */

function generateWildlife(w,h) {

  const animalCount = Math.min(
    180,
    Math.floor(w*h/1100)
  );

  for(let i=0;i<animalCount;i++) {

    const p = findLand(
      rand(2,w-3),
      rand(2,h-3),
      Math.max(8,Math.floor(w*.025))
    );

    if(!p) continue;

    const roll = Math.random();

    const type =
      roll<.42 ? 'rabbit' :
      roll<.70 ? 'wolf' :
      roll<.86 ? 'sheep' :
      'cow';

    addEntity(type,p.x,p.y,{});
  }
}


/* =========================================================
   ZNAJDOWANIE LĄDU
   ========================================================= */

function findLand(x,y,r=8) {

  for(let i=0;i<240;i++) {

    const xx = clamp(
      x+rand(-r,r),
      1,
      mapWidth-2
    );

    const yy = clamp(
      y+rand(-r,r),
      1,
      mapHeight-2
    );

    const t = tileAt(xx,yy);

    if(
      t &&
      ['grass','forest','sand','road'].includes(t.type) &&
      !entityAt(xx,yy) &&
      !buildingAt(xx,yy)
    ) {
      return {x:xx,y:yy};
    }
  }

  return null;
}


/* =========================================================
   KRÓLESTWA, ISTOTY I BUDYNKI
   ========================================================= */

function createKingdom(name) {

  const id = 'k'+Math.random().toString(36).slice(2,9);

  const palette = [
    '#d95d54',
    '#4f9bd7',
    '#d4a83c',
    '#8e6acb',
    '#48a878',
    '#d47cae',
    '#54b9b0',
    '#a5a84c'
  ];

  const kingdom = {
    id,
    name,
    color:palette[kingdoms.length%palette.length],
    population:0,
    food:25,
    territory:[],
    king:null,
    age:0
  };

  kingdoms.push(kingdom);

  return kingdom;
}

function addEntity(type,x,y,extra={}) {

  if(!inside(x,y)) return null;

  const entity = {
    id:'e'+Math.random().toString(36).slice(2),
    type,
    x,
    y,
    age:0,
    hunger:0,
    health:100,
    energy:100,
    happiness:80,
    moveWait:rand(0,4),

    // Pozycja logiczna jest całkowita, wizualna płynnie się zmienia.
    visualX:x,
    visualY:y,
    moveFromX:x,
    moveFromY:y,
    moveToX:x,
    moveToY:y,
    moveProgress:1,
    moveDuration:520,

    behavior:'wander',
    behaviorTimer:0,
    homeX:x,
    homeY:y,

    name:type==='human'
      ? NAMES[rand(0,NAMES.length-1)]
      : '',
    kingdom:extra.kingdom||null,
    wild:!!extra.wild,
    alive:true
  };

  entities.push(entity);

  if(type==='human' && entity.kingdom) {

    const kingdom = kingdoms.find(
      k=>k.id===entity.kingdom
    );

    if(kingdom) {
      kingdom.population++;

      if(!kingdom.king) {
        kingdom.king=entity.id;
      }
    }
  }

  return entity;
}

function addBuilding(type,x,y,kingdomId=null) {

  if(!inside(x,y)) return null;

  const terrain = tileAt(x,y);

  if(
    !terrain ||
    !['grass','forest','sand','road'].includes(terrain.type) ||
    buildingAt(x,y)
  ) {
    return null;
  }

  const building = {
    id:'b'+Math.random().toString(36).slice(2),
    type,
    x,
    y,
    kingdom:kingdomId,
    health:100,
    level:1
  };

  buildings.push(building);

  terrain.owner=kingdomId;

  return building;
}

function entityAt(x,y) {
  return entities.find(
    e=>e.alive && e.x===x && e.y===y
  );
}

function buildingAt(x,y) {
  return buildings.find(
    b=>b.x===x && b.y===y
  );
}


/* =========================================================
   COFANIE I PONAWIANIE
   ========================================================= */

function saveHistory() {

  undoStack.push(JSON.stringify({
    map,
    entities,
    buildings,
    kingdoms,
    gold,
    wood,
    happiness
  }));

  if(undoStack.length>20) {
    undoStack.shift();
  }

  redoStack=[];
}

function restoreState(raw) {

  const state = JSON.parse(raw);

  map = state.map;
  entities = state.entities;

  entities.forEach(entity=>{
    if(entity.type==='tree') return;

    entity.visualX=Number.isFinite(entity.visualX)?entity.visualX:entity.x;
    entity.visualY=Number.isFinite(entity.visualY)?entity.visualY:entity.y;
    entity.moveFromX=Number.isFinite(entity.moveFromX)?entity.moveFromX:entity.x;
    entity.moveFromY=Number.isFinite(entity.moveFromY)?entity.moveFromY:entity.y;
    entity.moveToX=Number.isFinite(entity.moveToX)?entity.moveToX:entity.x;
    entity.moveToY=Number.isFinite(entity.moveToY)?entity.moveToY:entity.y;
    entity.moveProgress=Number.isFinite(entity.moveProgress)?entity.moveProgress:1;
    entity.moveDuration=entity.moveDuration||550;
  });

  buildings = state.buildings;
  kingdoms = state.kingdoms;

  gold = state.gold;
  wood = state.wood;
  happiness = state.happiness;

  mapHeight = map.length;
  mapWidth = map[0].length;

  updateUI();
  render();
}

function undo() {

  if(!undoStack.length) {
    return notify('Nie ma czego cofnąć.');
  }

  redoStack.push(JSON.stringify({
    map,entities,buildings,kingdoms,gold,wood,happiness
  }));

  restoreState(undoStack.pop());
}

function redo() {

  if(!redoStack.length) {
    return notify('Nie ma czego ponowić.');
  }

  undoStack.push(JSON.stringify({
    map,entities,buildings,kingdoms,gold,wood,happiness
  }));

  restoreState(redoStack.pop());
}


/* =========================================================
   NARZĘDZIA GRACZA
   ========================================================= */

function setTool(tool) {

  currentTool=tool;

  document.querySelectorAll('[data-tool]').forEach(button=>{
    button.classList.toggle(
      'active',
      button.dataset.tool===tool
    );
  });

  notify('Wybrano moc: '+toolName(tool));
}

function toolName(tool) {

  const names = {
    grass:'Trawa',
    water:'Woda',
    sand:'Piasek',
    forest:'Las',
    mountain:'Góry',
    snow:'Śnieg',
    human:'Człowiek',
    cow:'Krowa',
    sheep:'Owca',
    wolf:'Wilk',
    rabbit:'Królik',
    tree:'Drzewo',
    house:'Dom',
    village:'Wioska',
    castle:'Zamek',
    farm:'Farma',
    road:'Droga',
    erase:'Gumka',
    fire:'Ogień',
    lightning:'Piorun',
    bomb:'Wybuch',
    heal:'Uzdrowienie'
  };

  return names[tool]||tool;
}

function applyBrush(cx,cy,action) {

  const radius = Math.floor((brush-1)/2);

  for(let y=cy-radius;y<=cy+radius;y++) {
    for(let x=cx-radius;x<=cx+radius;x++) {
      if(inside(x,y)) action(x,y);
    }
  }
}

function useTool(x,y) {

  if(!inside(x,y)) return;

  if(
    ['fire','lightning','bomb','heal'].includes(currentTool)
  ) {

    saveHistory();

    if(currentTool==='fire') {
      applyBrush(x,y,(xx,yy)=>{
        tileAt(xx,yy).fire=100;
      });
    }

    if(currentTool==='lightning') {

      tileAt(x,y).fire=100;

      const nearby = entities
        .filter(e=>e.alive)
        .filter(e=>
          Math.abs(e.x-x)<5 &&
          Math.abs(e.y-y)<5
        )
        .slice(0,5);

      nearby.forEach(e=>{
        e.health-=rand(35,80);
      });
    }

    if(currentTool==='bomb') {

      applyBrush(x,y,(xx,yy)=>{

        const tile = tileAt(xx,yy);

        tile.type='sand';
        tile.fire=0;

        const entity = entityAt(xx,yy);
        if(entity) entity.health=0;

        const building = buildingAt(xx,yy);
        if(building) building.health=0;
      });
    }

    if(currentTool==='heal') {

      applyBrush(x,y,(xx,yy)=>{

        const entity = entityAt(xx,yy);

        if(entity) {
          entity.health=100;
          entity.hunger=0;
        }

        tileAt(xx,yy).fire=0;
      });
    }

    cleanDead();
    render();
    updateUI();

    return;
  }

  if(
    ['grass','water','sand','forest','mountain','snow','road'].includes(currentTool)
  ) {

    saveHistory();

    applyBrush(x,y,(xx,yy)=>{
      const tile = tileAt(xx,yy);
      tile.type=currentTool;
      tile.fire=0;
    });

    render();
    updateUI();

    return;
  }

  if(currentTool==='erase') {

    saveHistory();

    applyBrush(x,y,(xx,yy)=>{

      const entity = entityAt(xx,yy);
      if(entity) killEntity(entity);

      const building = buildingAt(xx,yy);

      if(building) {
        buildings=buildings.filter(
          item=>item!==building
        );
      }

      tileAt(xx,yy).fire=0;
    });

    render();
    updateUI();

    return;
  }

  if(currentTool==='tree' || SPECIES[currentTool]) {

    saveHistory();

    applyBrush(x,y,(xx,yy)=>{

      if(
        !entityAt(xx,yy) &&
        !buildingAt(xx,yy) &&
        ['grass','forest','sand'].includes(tileAt(xx,yy).type)
      ) {
        addEntity(
          currentTool,
          xx,
          yy,
          {wild:currentTool==='tree'}
        );
      }
    });

    render();
    updateUI();

    return;
  }

  if(
    ['house','farm','castle','village'].includes(currentTool)
  ) {

    saveHistory();

    if(currentTool==='village') {

      const kingdom = createKingdom(
        'Nowa osada '+(kingdoms.length+1)
      );

      addBuilding(
        'castle',
        x,
        y,
        kingdom.id
      );

      for(let i=0;i<4;i++) {

        const p = findLand(x,y,5);

        if(p) {
          addEntity('human',p.x,p.y,{
            kingdom:kingdom.id
          });

          if(i<2) {
            addBuilding(
              'house',
              p.x+1,
              p.y,
              kingdom.id
            );
          }
        }
      }

    } else {

      addBuilding(
        currentTool,
        x,
        y,
        nearestKingdom(x,y)
      );
    }

    render();
    updateUI();
  }
}

function nearestKingdom(x,y) {

  let best=null;
  let distance=Infinity;

  for(const entity of entities) {

    if(entity.type!=='human' || !entity.kingdom) {
      continue;
    }

    const d =
      Math.abs(entity.x-x)+Math.abs(entity.y-y);

    if(d<distance) {
      best=entity.kingdom;
      distance=d;
    }
  }

  return distance<12 ? best : null;
}

function killEntity(entity) {

  entity.alive=false;

  if(entity.type==='human' && entity.kingdom) {

    const kingdom = kingdoms.find(
      k=>k.id===entity.kingdom
    );

    if(kingdom) {
      kingdom.population=Math.max(
        0,
        kingdom.population-1
      );
    }
  }
}

function cleanDead() {

  entities=entities.filter(
    e=>e.alive && e.health>0
  );

  buildings=buildings.filter(
    b=>b.health>0
  );
}


/* =========================================================
   KAMERA I POZYCJE
   ========================================================= */

function screenToTile(sx,sy) {

  const wx =
    (sx-canvas.clientWidth/2-camera.x)/zoom+
    mapWidth*TILE/2;

  const wy =
    (sy-canvas.clientHeight/2-camera.y)/zoom+
    mapHeight*TILE/2;

  return {
    x:Math.floor(wx/TILE),
    y:Math.floor(wy/TILE)
  };
}

function tileToScreen(x,y) {

  return {
    x:
      canvas.clientWidth/2+
      camera.x+
      (x*TILE-mapWidth*TILE/2+TILE/2)*zoom,

    y:
      canvas.clientHeight/2+
      camera.y+
      (y*TILE-mapHeight*TILE/2+TILE/2)*zoom
  };
}


/* =========================================================
   RYSOWANIE ŚWIATA
   ========================================================= */

function drawWorld() {
  if(!window.PixelGraphics) return;

  // Renderer dostaje pozycje wizualne; AI nadal używa całych pól e.x/e.y.
  const renderEntities=entities.map(entity=>{
    if(entity.type==='tree') return entity;
    return {
      ...entity,
      x:Number.isFinite(entity.visualX)?entity.visualX:entity.x,
      y:Number.isFinite(entity.visualY)?entity.visualY:entity.y
    };
  });

  window.PixelGraphics.drawScene({
    ctx, canvas, map,
    entities:renderEntities,
    buildings, kingdoms, selected,
    camera, zoom, mapWidth, mapHeight, TILE,
    showGrid, animationFrame, hour, day, season, weather
  });
}


/* =========================================================
   ZOPTYMALIZOWANA MINIMAPA
   ========================================================= */

function drawMiniMap() {

  if(!map.length) return;

  const mw=mini.width;
  const mh=mini.height;

  /*
    Nie rysujemy każdego pola ogromnej mapy.
    Minimapę tworzymy przez próbkowanie mapy do
    stałej rozdzielczości 240 × 150.
  */

  const sx=mapWidth/mw;
  const sy=mapHeight/mh;

  for(let py=0;py<mh;py++) {

    const mapY=Math.min(
      mapHeight-1,
      Math.floor(py*sy)
    );

    for(let px=0;px<mw;px++) {

      const mapX=Math.min(
        mapWidth-1,
        Math.floor(px*sx)
      );

      const tile=map[mapY][mapX];

      mctx.fillStyle=
        TERRAIN[tile.type]||'#57994b';

      mctx.fillRect(px,py,1,1);
    }
  }

  /*
    Zaznaczamy pozycje mieszkańców.
    Na minimapie nie rysujemy każdego drzewa
    i każdego zwierzęcia.
  */

  for(const entity of entities) {

    if(
      entity.type!=='human' ||
      !entity.alive ||
      !entity.kingdom
    ) continue;

    const kingdom=kingdoms.find(
      k=>k.id===entity.kingdom
    );

    if(!kingdom) continue;

    mctx.fillStyle=kingdom.color;

    mctx.fillRect(
      entity.x/mapWidth*mw,
      entity.y/mapHeight*mh,
      2,
      2
    );
  }

  const viewW=canvas.clientWidth/zoom/TILE;
  const viewH=canvas.clientHeight/zoom/TILE;

  const centerX=
    mapWidth/2-camera.x/zoom/TILE;

  const centerY=
    mapHeight/2-camera.y/zoom/TILE;

  mctx.strokeStyle='#ffffff';
  mctx.lineWidth=1.5;

  mctx.strokeRect(
    (centerX-viewW/2)*mw/mapWidth,
    (centerY-viewH/2)*mh/mapHeight,
    viewW*mw/mapWidth,
    viewH*mh/mapHeight
  );
}

function render() {

  if(!canvas.width) return;

  drawWorld();
  drawMiniMap();
}

function resize() {

  const dpr=Math.min(
    window.devicePixelRatio||1,
    2
  );

  const w=canvas.clientWidth;
  const h=canvas.clientHeight;

  canvas.width=Math.floor(w*dpr);
  canvas.height=Math.floor(h*dpr);

  ctx.setTransform(dpr,0,0,dpr,0,0);

  render();
}


/* =========================================================
   WYBIERANIE OBIEKTÓW
   ========================================================= */

function selectAt(x,y) {

  if(!inside(x,y)) return;

  const entity=entityAt(x,y);
  const building=buildingAt(x,y);

  if(entity) {
    selected={
      kind:'entity',
      id:entity.id,
      x,
      y
    };
  } else if(building) {
    selected={
      kind:'building',
      id:building.id,
      x,
      y
    };
  } else {
    selected={
      kind:'tile',
      x,
      y
    };
  }

  updateSelected();
  render();
}

function updateSelected() {

  const element=$('selectedInfo');

  if(!selected) {
    element.textContent=
      'Wybierz pole lub istotę na mapie.';
    return;
  }

  const entity =
    selected.kind==='entity'
      ? entities.find(e=>e.id===selected.id)
      : null;

  const building =
    selected.kind==='building'
      ? buildings.find(b=>b.id===selected.id)
      : null;

  if(entity) {

    element.innerHTML=`
      <b>${SPECIES[entity.type]?.icon||'🌳'}
      ${entity.name||toolName(entity.type)}</b><br>
      Pozycja: ${entity.x+1}, ${entity.y+1}<br>
      Wiek: ${Math.floor(entity.age)} dni<br>
      Zdrowie: ${Math.max(0,Math.floor(entity.health))}%<br>
      ${
        entity.type==='human'
        ? 'Głód: '+Math.floor(entity.hunger)+'%<br>Energia: '+Math.floor(entity.energy)+'%'
        : 'Dzika istota'
      }
    `;

    return;
  }

  if(building) {

    element.innerHTML=`
      <b>${toolName(building.type)}</b><br>
      Pozycja: ${building.x+1}, ${building.y+1}<br>
      Wytrzymałość: ${building.health}%<br>
      ${building.kingdom?'Należy do królestwa':'Niezależny budynek'}
    `;

    return;
  }

  const tile=tileAt(selected.x,selected.y);

  if(!tile) return;

  element.innerHTML=`
    <b>Pole ${selected.x+1}, ${selected.y+1}</b><br>
    Biom: ${toolName(tile.type)}<br>
    ${tile.fire?'🔥 Pożar!':'Spokojny teren'}<br>
    ${tile.owner?'Terytorium królestwa':''}
  `;
}


/* =========================================================
   AKTUALIZACJA STATYSTYK
   ========================================================= */

function updateUI() {

  let humans=0;
  let animals=0;
  let trees=0;
  let water=0;

  for(const entity of entities) {

    if(!entity.alive) continue;

    if(entity.type==='human') humans++;
    else if(entity.type==='tree') trees++;
    else animals++;
  }

  for(let y=0;y<mapHeight;y++) {
    for(let x=0;x<mapWidth;x++) {
      if(map[y][x].type==='water') water++;
    }
  }

  const villages=buildings.filter(
    b=>b.type==='castle'
  ).length;

  $('gold').textContent=gold.toLocaleString('pl-PL');
  $('wood').textContent=wood;
  $('population').textContent=humans;
  $('kingdoms').textContent=kingdoms.length;

  $('creaturesStat').textContent=humans+animals;
  $('villagesStat').textContent=villages;
  $('treesStat').textContent=trees;
  $('animalsStat').textContent=animals;

  $('waterStat').textContent=
    Math.round(water/(mapWidth*mapHeight)*100)+'%';

  $('dateLabel').textContent=
    `Dzień ${day} · ${String(hour).padStart(2,'0')}:00`;

  $('clockLabel').textContent=
    String(hour).padStart(2,'0')+':00';

  $('yearLabel').textContent='Rok '+year;

  $('season').textContent=season;
  $('weather').textContent=weather;

  $('seasonIcon').textContent=
    season==='Zima'?'❄️':
    season==='Jesień'?'🍂':
    season==='Wiosna'?'🌱':'☀️';

  $('weatherIcon').textContent=
    weather==='Deszczowo'?'🌧️':
    weather==='Śnieg'?'❄️':
    weather==='Pochmurno'?'☁️':
    weather==='Wietrznie'?'🌬️':'☀️';

  $('temperature').textContent=
    season==='Zima'?'−3°C':
    season==='Lato'?'24°C':
    season==='Wiosna'?'15°C':'10°C';

  $('happiness').textContent=
    Math.round(happiness)+'%';

  $('worldName').textContent=worldName;

  $('worldStatus').textContent=
    paused?'Symulacja zatrzymana':'Świat symuluje życie';

  $('liveDot').style.background=
    paused?'#ffbf50':'#48f69b';

  if(selected) updateSelected();
}

function notify(message) {

  const element=$('toast');

  element.textContent=message;
  element.classList.add('show');

  clearTimeout(toastTimer);

  toastTimer=setTimeout(()=>{
    element.classList.remove('show');
  },2200);
}


/* =========================================================
   SYMULACJA ŻYCIA
   ========================================================= */

function passable(x,y) {

  const tile=tileAt(x,y);

  return tile &&
    ['grass','forest','sand','road','snow'].includes(tile.type) &&
    !tile.fire;
}

function entityDistance(a,b) {
  return Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
}

function nearestEntity(entity, types, radius=12) {
  let best=null, bestDistance=Infinity;

  for(const other of entities) {
    if(!other.alive || other===entity || !types.includes(other.type)) continue;

    const d=entityDistance(entity,other);

    if(d<bestDistance && d<=radius) {
      best=other;
      bestDistance=d;
    }
  }

  return best;
}

function nearestBuilding(entity, type, radius=30) {
  let best=null, bestDistance=Infinity;

  for(const building of buildings) {
    if(building.type!==type) continue;

    if(entity.kingdom && building.kingdom &&
       building.kingdom!==entity.kingdom) continue;

    const d=Math.abs(building.x-entity.x)+
      Math.abs(building.y-entity.y);

    if(d<bestDistance && d<=radius) {
      best=building;
      bestDistance=d;
    }
  }

  return best;
}

function canMoveTo(entity,x,y) {
  if(!passable(x,y)) return false;

  const occupant=entityAt(x,y);
  if(occupant && occupant!==entity) return false;

  if(buildingAt(x,y)) return false;

  // Drzewa są przeszkodami, ale nie blokują całych lasów.
  const tree=entities.find(e=>
    e.alive && e.type==='tree' && e.x===x && e.y===y
  );

  return !tree;
}

function beginEntityMove(entity,x,y) {
  if(entity.moveProgress!==undefined && entity.moveProgress<1) return false;
  if(!canMoveTo(entity,x,y)) return false;

  const dx=x-entity.x;
  const dy=y-entity.y;

  // Nie pozwalamy przecinać narożników dwóch przeszkód.
  if(dx!==0 && dy!==0) {
    if(!passable(entity.x+dx,entity.y) ||
       !passable(entity.x,entity.y+dy)) return false;
  }

  entity.moveFromX=Number.isFinite(entity.visualX)
    ? entity.visualX : entity.x;

  entity.moveFromY=Number.isFinite(entity.visualY)
    ? entity.visualY : entity.y;

  entity.moveToX=x;
  entity.moveToY=y;
  entity.moveProgress=0;

  const base={
    human:560,
    cow:850,
    sheep:690,
    rabbit:390,
    wolf:460
  }[entity.type]||600;

  entity.moveDuration=base*(weather==='Deszczowo'?1.18:1);

  entity.x=x;
  entity.y=y;

  return true;
}

function updateVisualMovement(deltaMs) {
  if(paused) return;

  const dt=Math.min(50,Math.max(0,deltaMs||16));

  for(const entity of entities) {
    if(!entity.alive || entity.type==='tree') continue;

    if(!Number.isFinite(entity.visualX)) entity.visualX=entity.x;
    if(!Number.isFinite(entity.visualY)) entity.visualY=entity.y;
    if(!Number.isFinite(entity.moveProgress)) entity.moveProgress=1;

    if(entity.moveProgress>=1) {
      entity.visualX=entity.x;
      entity.visualY=entity.y;
      continue;
    }

    entity.moveProgress=Math.min(
      1,
      entity.moveProgress+dt/(entity.moveDuration||550)
    );

    // Łagodne przyspieszenie i wyhamowanie.
    const t=entity.moveProgress;
    const eased=t*t*(3-2*t);

    entity.visualX=entity.moveFromX+
      (entity.moveToX-entity.moveFromX)*eased;

    entity.visualY=entity.moveFromY+
      (entity.moveToY-entity.moveFromY)*eased;

    if(t>=1) {
      entity.visualX=entity.moveToX;
      entity.visualY=entity.moveToY;
    }
  }
}

function chooseStepToward(entity,targetX,targetY) {
  const directions=[
    [1,0],[-1,0],[0,1],[0,-1],
    [1,1],[-1,-1],[1,-1],[-1,1]
  ];

  const candidates=[];

  for(const [dx,dy] of directions) {
    const x=entity.x+dx;
    const y=entity.y+dy;

    if(!canMoveTo(entity,x,y)) continue;

    if(dx!==0 && dy!==0 &&
       (!passable(entity.x+dx,entity.y) ||
        !passable(entity.x,entity.y+dy))) continue;

    const terrain=tileAt(x,y)?.type;

    const terrainBonus=
      terrain==='grass' &&
      ['cow','sheep','rabbit'].includes(entity.type) ? -.25 :
      terrain==='road' && entity.type==='human' ? -.35 : 0;

    candidates.push({
      x,
      y,
      score:Math.hypot(targetX-x,targetY-y)+
        terrainBonus+Math.random()*.22
    });
  }

  candidates.sort((a,b)=>a.score-b.score);

  return candidates[0]||null;
}

function wanderStep(entity,radius=7) {
  const directions=[
    [1,0],[-1,0],[0,1],[0,-1],
    [1,1],[-1,-1],[1,-1],[-1,1]
  ].sort(()=>Math.random()-.5);

  for(const [dx,dy] of directions) {
    const x=entity.x+dx;
    const y=entity.y+dy;

    if(Math.abs(x-(entity.homeX??entity.x))>radius ||
       Math.abs(y-(entity.homeY??entity.y))>radius) continue;

    if(!canMoveTo(entity,x,y)) continue;

    if(dx!==0 && dy!==0 &&
       (!passable(entity.x+dx,entity.y) ||
        !passable(entity.x,entity.y+dy))) continue;

    return {x,y};
  }

  return null;
}

function moveEntity(entity) {
  if(!entity.alive || entity.type==='tree') return;

  if(entity.moveProgress!==undefined && entity.moveProgress<1) return;
  if(entity.moveWait-->0) return;

  entity.moveWait=rand(0,2);
  entity.behaviorTimer=Math.max(0,(entity.behaviorTimer||0)-1);

  let target=null;

  if(entity.type==='human') {
    entity.hunger=clamp(entity.hunger+rand(1,2),0,100);
    entity.energy=clamp(entity.energy-rand(0,1),0,100);

    const farm=nearestBuilding(entity,'farm',35);
    const house=nearestBuilding(entity,'house',35);

    if(entity.hunger>48 && farm) {
      entity.behavior='seeking-food';

      const d=Math.abs(farm.x-entity.x)+
        Math.abs(farm.y-entity.y);

      if(d<=2) {
        entity.hunger=Math.max(0,entity.hunger-42);
        entity.happiness=clamp((entity.happiness||80)+4,0,100);
      } else {
        target={x:farm.x,y:farm.y};
      }

    } else if(entity.energy<28 && house) {
      entity.behavior='resting';

      const d=Math.abs(house.x-entity.x)+
        Math.abs(house.y-entity.y);

      if(d<=1) {
        entity.energy=clamp(entity.energy+18,0,100);

        if(entity.energy>75) {
          entity.behavior='wander';
        }
      } else {
        target={x:house.x,y:house.y};
      }

    } else {
      entity.behavior='wandering';
    }

    if(entity.hunger>=100) entity.health-=2;
    if(entity.energy<=5) entity.energy=clamp(entity.energy+8,0,100);

    if(entity.hunger<35 && entity.age>18 && Math.random()<.0015) {
      const mate=nearestEntity(entity,['human'],2);

      if(mate && mate.kingdom===entity.kingdom &&
         entity.kingdom && Math.random()<.2) {

        const p=findLand(entity.x,entity.y,2);

        if(p) {
          addEntity('human',p.x,p.y,{
            kingdom:entity.kingdom
          });

          notify('👶 W królestwie urodziło się dziecko!');
        }
      }
    }
  }

  if(entity.type==='wolf') {
    const prey=nearestEntity(entity,['rabbit','sheep'],10);

    if(prey) {
      entity.behavior='hunting';

      if(entityDistance(entity,prey)<=1) {
        killEntity(prey);
        entity.hunger=0;
        entity.health=Math.min(100,entity.health+12);
      } else {
        target={x:prey.x,y:prey.y};
      }

    } else {
      entity.behavior='patrolling';
    }
  }

  if(['rabbit','sheep','cow'].includes(entity.type)) {
    const predator=nearestEntity(
      entity,
      ['wolf'],
      entity.type==='rabbit'?7:5
    );

    if(predator) {
      entity.behavior='fleeing';

      target={
        x:entity.x+Math.sign(entity.x-predator.x)*5,
        y:entity.y+Math.sign(entity.y-predator.y)*5
      };

    } else if(entity.type==='cow' || entity.type==='sheep') {
      entity.behavior='grazing';

      if(Math.random()<.18) {
        const ground=tileAt(entity.x,entity.y);

        if(ground && ground.type==='grass') {
          entity.hunger=0;
        }
      }

    } else {
      entity.behavior='foraging';
    }
  }

  if(target) {
    const step=chooseStepToward(entity,target.x,target.y);

    if(step && beginEntityMove(entity,step.x,step.y)) {
      return;
    }
  }

  const step=wanderStep(
    entity,
    entity.type==='human'?10:8
  );

  if(step) {
    beginEntityMove(entity,step.x,step.y);
  }
}

function spreadFire() {

  for(let y=0;y<mapHeight;y++) {
    for(let x=0;x<mapWidth;x++) {

      const tile=tileAt(x,y);

      if(tile.fire<=0) continue;

      tile.fire-=rand(1,3);

      if(
        tile.type==='forest' &&
        Math.random()<.12
      ) {
        tile.type='grass';
      }

      if(Math.random()<.04) {

        const nx=x+rand(-1,1);
        const ny=y+rand(-1,1);

        const neighbour=tileAt(nx,ny);

        if(
          neighbour &&
          ['forest','grass'].includes(neighbour.type)
        ) {
          neighbour.fire=80;
        }
      }

      const entity=entityAt(x,y);
      if(entity) entity.health-=4;

      const building=buildingAt(x,y);
      if(building) building.health-=3;
    }
  }

  cleanDead();
}

function simulationStep() {

  if(paused) return;

  tick++;

  for(let n=0;n<speed;n++) {

    hour++;

    if(hour>=24) {

      hour=0;
      day++;

      if(day%7===0) {

        const index=SEASONS.indexOf(season);

        season=SEASONS[(index+1)%4];

        if(index===3) year++;

        weather=
          season==='Zima'
          ? (Math.random()<.7?'Śnieg':'Pochmurno')
          : WEATHER[rand(0,WEATHER.length-1)];
      }

      dailyEconomy();
    }

    if(tick%2===0) {
      entities.forEach(moveEntity);
    }

    if(tick%3===0) {
      spreadFire();
    }
  }

  if(tick%10===0) {
    updateUI();
  }

  render();
}

function dailyEconomy() {

  for(const kingdom of kingdoms) {

    const people=entities.filter(
      e=>
        e.alive &&
        e.type==='human' &&
        e.kingdom===kingdom.id
    );

    kingdom.population=people.length;

    kingdom.food+=
      buildings.filter(
        b=>
          b.type==='farm' &&
          b.kingdom===kingdom.id
      ).length*3-people.length;

    if(kingdom.food<0) {

      for(const person of people) {
        person.health-=3;
      }

      happiness=Math.max(20,happiness-2);

    } else {

      happiness=Math.min(100,happiness+.2);
    }
  }

  gold+=entities.filter(
    e=>e.alive && e.type==='human'
  ).length*2;

  entities.forEach(entity=>{

    if(entity.alive) {
      entity.age+=1;
    }

    if(
      entity.type==='tree' &&
      Math.random()<.025
    ) {

      const p=findLand(entity.x,entity.y,2);

      if(p) {
        addEntity('tree',p.x,p.y,{wild:true});
      }
    }
  });

  cleanDead();
}


/* =========================================================
   OBSŁUGA KAMERY I MYSZY
   ========================================================= */

function pointerDown(e) {

  const rect=canvas.getBoundingClientRect();

  lastPointer={
    x:e.clientX-rect.left,
    y:e.clientY-rect.top
  };

  if(e.button===2 || e.button===1 || spaceDown) {

    panning=true;

    canvas.setPointerCapture(e.pointerId);

    return;
  }

  if(e.button===0) {

    const tile=screenToTile(
      lastPointer.x,
      lastPointer.y
    );

    if(!inside(tile.x,tile.y)) return;

    drawing=true;

    useTool(tile.x,tile.y);
    selectAt(tile.x,tile.y);

    canvas.setPointerCapture(e.pointerId);
  }
}

function pointerMove(e) {

  const rect=canvas.getBoundingClientRect();

  const point={
    x:e.clientX-rect.left,
    y:e.clientY-rect.top
  };

  if(panning) {

    camera.x+=point.x-lastPointer.x;
    camera.y+=point.y-lastPointer.y;

    lastPointer=point;

    render();

    return;
  }

  if(drawing) {

    const tile=screenToTile(
      point.x,
      point.y
    );

    if(
      inside(tile.x,tile.y) &&
      (!selected ||
       selected.x!==tile.x ||
       selected.y!==tile.y)
    ) {

      useTool(tile.x,tile.y);

      selected={
        kind:'tile',
        x:tile.x,
        y:tile.y
      };
    }
  }

  lastPointer=point;
}

function pointerUp() {
  drawing=false;
  panning=false;
}

function zoomAt(delta) {

  const previous=zoom;

  zoom=clamp(
    zoom+delta,
    .22,
    3.2
  );

  if(previous!==zoom) {
    render();
  }
}

function centerMap() {

  camera={x:0,y:0};
  zoom=1;

  render();
}


/* =========================================================
   ZAPIS I WCZYTYWANIE
   ========================================================= */

function saveGame() {

  const data={
    version:12,
    mapWidth,
    mapHeight,
    map,
    entities,
    buildings,
    kingdoms,
    day,
    hour,
    year,
    season,
    weather,
    gold,
    wood,
    happiness,
    worldName,
    world,
    zoom
  };

  try {

    localStorage.setItem(
      'pixelWorldGodSave',
      JSON.stringify(data)
    );

    notify('💾 Świat został zapisany!');

  } catch(error) {

    notify(
      'Brak miejsca na zapis. Użyj Eksportu.'
    );
  }
}

function loadData(data) {

  if(
    !data ||
    !Array.isArray(data.map) ||
    !Array.isArray(data.entities)
  ) {
    throw new Error('Nieprawidłowy zapis');
  }

  map=data.map;

  mapHeight=map.length;
  mapWidth=map[0].length;

  entities=data.entities;

  entities.forEach(entity=>{
    if(entity.type==='tree') return;

    entity.visualX=Number.isFinite(entity.visualX)
      ? entity.visualX : entity.x;

    entity.visualY=Number.isFinite(entity.visualY)
      ? entity.visualY : entity.y;

    entity.moveFromX=Number.isFinite(entity.moveFromX)
      ? entity.moveFromX : entity.x;

    entity.moveFromY=Number.isFinite(entity.moveFromY)
      ? entity.moveFromY : entity.y;

    entity.moveToX=Number.isFinite(entity.moveToX)
      ? entity.moveToX : entity.x;

    entity.moveToY=Number.isFinite(entity.moveToY)
      ? entity.moveToY : entity.y;

    entity.moveProgress=Number.isFinite(entity.moveProgress)
      ? entity.moveProgress : 1;

    entity.moveDuration=entity.moveDuration||550;
    entity.behavior=entity.behavior||'wander';

    entity.homeX=Number.isFinite(entity.homeX)
      ? entity.homeX : entity.x;

    entity.homeY=Number.isFinite(entity.homeY)
      ? entity.homeY : entity.y;
  });

  buildings=data.buildings||[];
  kingdoms=data.kingdoms||[];

  day=data.day||1;
  hour=data.hour||0;
  year=data.year||1;

  season=data.season||'Lato';
  weather=data.weather||'Słonecznie';

  gold=data.gold||0;
  wood=data.wood||0;
  happiness=data.happiness||100;

  worldName=data.worldName||'Nowy Świat';
  world=data.world||{};

  zoom=data.zoom||1;
  camera={x:0,y:0};

  paused=false;

  updateUI();
  render();
}

function loadGame() {

  const raw=localStorage.getItem(
    'pixelWorldGodSave'
  );

  if(!raw) {
    notify('Nie znaleziono zapisu.');
    return false;
  }

  try {

    loadData(JSON.parse(raw));

    notify('📂 Wczytano świat!');

    return true;

  } catch(error) {

    notify('Nie udało się wczytać zapisu.');

    return false;
  }
}

function exportGame() {

  const data={
    version:12,
    mapWidth,
    mapHeight,
    map,
    entities,
    buildings,
    kingdoms,
    day,
    hour,
    year,
    season,
    weather,
    gold,
    wood,
    happiness,
    worldName,
    world,
    zoom
  };

  const blob=new Blob(
    [JSON.stringify(data)],
    {type:'application/json'}
  );

  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');

  link.href=url;

  link.download=
    'pixel-world-'+
    worldName.toLowerCase().replace(
      /[^a-z0-9ąćęłńóśźż]+/gi,
      '-'
    )+
    '.json';

  link.click();

  URL.revokeObjectURL(url);

  notify('Eksport świata gotowy.');
}

function importFile(file) {

  if(!file) return;

  const reader=new FileReader();

  reader.onload=()=>{

    try {

      loadData(JSON.parse(reader.result));

      saveGame();

      notify('Zaimportowano świat!');

    } catch(error) {

      notify(
        'Plik nie jest prawidłowym zapisem Pixel World.'
      );
    }
  };

  reader.readAsText(file);
}


/* =========================================================
   TWORZENIE NOWEGO ŚWIATA
   ========================================================= */

function startNewWorld() {

  worldName=
    $('newWorldName').value.trim() ||
    'Nowy Świat';

  const size=Number(
    $('worldSize').value||300
  );

  generateWorld(
    size,
    Math.round(size*.714)
  );

  $('welcome').classList.add('hidden');

  $('worldName').textContent=worldName;

  updateUI();
}


/* =========================================================
   PODŁĄCZENIE INTERFEJSU
   ========================================================= */

setupWorldSizes();

document.querySelectorAll('[data-tool]').forEach(button=>{

  button.addEventListener('click',()=>{
    setTool(button.dataset.tool);
  });
});

$('brushSize').addEventListener('input',e=>{

  brush=Number(e.target.value);

  $('brushValue').textContent=brush;
});

$('randomWorld').addEventListener('click',()=>{

  if(!confirm(
    'Wygenerować nowy świat? Niezapisane zmiany zostaną utracone.'
  )) return;

  worldName='Nowy Świat';

  const size=Number($('worldSize').value||300);

  generateWorld(
    size,
    Math.round(size*.714)
  );

  notify('Nowy świat został stworzony!');
});

canvas.addEventListener('pointerdown',pointerDown);
canvas.addEventListener('pointermove',pointerMove);
canvas.addEventListener('pointerup',pointerUp);
canvas.addEventListener('pointercancel',pointerUp);

canvas.addEventListener(
  'contextmenu',
  e=>e.preventDefault()
);

canvas.addEventListener(
  'wheel',
  e=>{
    e.preventDefault();
    zoomAt(e.deltaY<0?.12:-.12);
  },
  {passive:false}
);

window.addEventListener('keydown',e=>{

  if(e.code==='Space') {
    spaceDown=true;
    e.preventDefault();
  }

  if(e.ctrlKey && e.key.toLowerCase()==='z') {
    e.preventDefault();
    undo();
  }

  if(e.ctrlKey && e.key.toLowerCase()==='y') {
    e.preventDefault();
    redo();
  }
});

window.addEventListener('keyup',e=>{

  if(e.code==='Space') {
    spaceDown=false;
  }
});

$('zoomIn').onclick=()=>zoomAt(.18);
$('zoomOut').onclick=()=>zoomAt(-.18);
$('centerMap').onclick=centerMap;

$('pauseBtn').onclick=()=>{

  paused=!paused;

  $('pauseBtn').textContent=
    paused?'▶':'Ⅱ';

  updateUI();
};

$('speedBtn').onclick=()=>{

  speed=
    speed===1 ? 2 :
    speed===2 ? 4 :
    speed===4 ? 8 : 1;

  $('speedBtn').textContent='▶ x'+speed;
};

$('stepBtn').onclick=()=>{

  const wasPaused=paused;

  paused=false;

  simulationStep();

  paused=wasPaused;

  updateUI();
};

$('undoBtn').onclick=undo;
$('redoBtn').onclick=redo;

$('saveBtn').onclick=saveGame;
$('loadBtn').onclick=loadGame;
$('exportBtn').onclick=exportGame;

$('createWorldBtn').onclick=startNewWorld;

$('continueBtn').onclick=()=>{

  if(loadGame()) {
    $('welcome').classList.add('hidden');
  }
};

$('settingsBtn').onclick=()=>{
  $('settingsModal').classList.remove('hidden');
};

$('closeSettings').onclick=()=>{
  $('settingsModal').classList.add('hidden');
};

$('applySettings').onclick=()=>{

  speed=Number($('simSpeed').value);

  $('speedBtn').textContent='▶ x'+speed;

  showGrid=$('showGrid').value==='true';

  $('settingsModal').classList.add('hidden');

  render();

  notify('Ustawienia zastosowane.');
};

$('importFile').addEventListener(
  'change',
  e=>importFile(e.target.files[0])
);

$('loadBtn').addEventListener(
  'contextmenu',
  e=>{
    e.preventDefault();
    $('importFile').click();
  }
);

window.addEventListener('resize',resize);


/* =========================================================
   START SILNIKA
   ========================================================= */

generateWorld(mapWidth,mapHeight);

resize();

setInterval(simulationStep,1000);

let previousAnimationTime=0;

function animate(now=0) {
  const delta=previousAnimationTime ? now-previousAnimationTime : 16;
  previousAnimationTime=now;

  animationFrame++;
  updateVisualMovement(delta);

  // Świat rysujemy w każdej klatce, a minimapę rzadziej,
  // żeby duże mapy nie obciążały niepotrzebnie przeglądarki.
  drawWorld();
  if(animationFrame%6===0) drawMiniMap();

  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);

})();
