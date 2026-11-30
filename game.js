
(() => {
'use strict';

const $ = id => document.getElementById(id);
const canvas = $('world');
const ctx = canvas.getContext('2d');
const mini = $('miniMap');
const mctx = mini.getContext('2d');
const TILE = 24;
const TERRAIN = {
  grass:'#57994b',water:'#277db0',sand:'#cbb36c',forest:'#326f43',mountain:'#777f87',snow:'#d7e5d9',road:'#92734f'
};
const SEASONS = ['Wiosna','Lato','Jesień','Zima'];
const WEATHER = ['Słonecznie','Pochmurno','Deszczowo','Wietrznie'];
const NAMES = ['Aldor','Mira','Borin','Lina','Tomas','Eryk','Nela','Oskar','Runa','Marek','Ivar','Zora','Kamil','Elin','Dorian','Maja','Niko','Lara'];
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
let mapWidth = 110;
let mapHeight = 80;
let weatherParticles = [];
let eventHistory = [];
let lastSimEventDay = 0;

const rand = (a,b) => Math.floor(Math.random()*(b-a+1))+a;
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const key = (x,y) => `${x},${y}`;
const inside = (x,y) => x>=0&&y>=0&&x<mapWidth&&y<mapHeight;
const tileAt = (x,y) => inside(x,y) ? map[y][x] : null;

function makeTile(type='grass') { return {type,fire:0,owner:null}; }

function emptyWorld(w=mapWidth,h=mapHeight) {
  mapWidth=w;
  mapHeight=h;
  map=Array.from({length:h},()=>Array.from({length:w},()=>makeTile('water')));
  entities=[];
  buildings=[];
  kingdoms=[];
  eventHistory=[];
  day=1;
  hour=8;
  year=1;
  tick=0;
  gold=1000;
  wood=250;
  happiness=100;
  world={seed:Math.random().toString(36).slice(2,9),created:Date.now()};
}

function noise(x,y) {
  const a=Math.sin(x*.115+Math.cos(y*.071)*2.1)*.52;
  const b=Math.cos(y*.13-x*.041)*.28;
  const c=Math.sin((x+y)*.047)*.2;
  return a+b+c;
}

function generateWorld(w=mapWidth,h=mapHeight) {
  emptyWorld(w,h);
  const cx=w*.5,cy=h*.5;

  for(let y=0;y<h;y++) {
    for(let x=0;x<w;x++) {
      const nx=(x-cx)/(w*.47),ny=(y-cy)/(h*.47);
      const distance=Math.sqrt(nx*nx+ny*ny);
      const n=noise(x,y);
      const island=1-distance+n*.55;
      let type='water';

      if(island>.12) type='grass';
      if(island>.08&&island<.17) type='sand';

      if(type==='grass') {
        const climate=Math.sin(x*.05)+Math.cos(y*.06);
        if(n>.48&&climate>.25) type='mountain';
        else if(n<-.18) type='forest';
        else if(climate<-.9) type='snow';
      }

      map[y][x]=makeTile(type);
    }
  }

  // River winding across the main continent
  let riverX=Math.floor(w*.48);

  for(let y=0;y<h;y++) {
    riverX=clamp(riverX+rand(-1,1),Math.floor(w*.28),Math.floor(w*.72));

    for(let d=-1;d<=1;d++) {
      if(tileAt(riverX+d,y)&&Math.random()>.1) {
        map[y][riverX+d]=makeTile('water');
      }
    }
  }

  // Small lakes and wooded clusters
  for(let n=0;n<10;n++) {
    const cx0=rand(8,w-9),cy0=rand(8,h-9),r=rand(2,5);

    for(let y=cy0-r;y<=cy0+r;y++) {
      for(let x=cx0-r;x<=cx0+r;x++) {
        if(tileAt(x,y)&&(x-cx0)**2+(y-cy0)**2<r*r&&Math.random()>.2) {
          map[y][x]=makeTile(n%3===0?'water':'forest');
        }
      }
    }
  }

  // Trees are independent entities, placed in forest and grass.
  for(let y=0;y<h;y++) {
    for(let x=0;x<w;x++) {
      const t=tileAt(x,y);

      if((t.type==='forest'&&Math.random()<.3)||(t.type==='grass'&&Math.random()<.045)) {
        addEntity('tree',x,y,{wild:true});
      }
    }
  }

  // Starter hamlet in a fertile area.
  const start=findLand(Math.floor(w*.28),Math.floor(h*.55),12);

  if(start) {
    const k=createKingdom('Królestwo Świtu');

    for(let i=0;i<5;i++) {
      addEntity('human',start.x+rand(-2,2),start.y+rand(-2,2),{kingdom:k.id});
    }

    addBuilding('house',start.x,start.y,k.id);
    addBuilding('farm',start.x+2,start.y,k.id);
    addBuilding('house',start.x-2,start.y+1,k.id);
    addBuilding('castle',start.x,start.y-3,k.id);

    for(let i=0;i<4;i++) {
      addEntity('cow',start.x+rand(3,6),start.y+rand(2,5),{});
    }
  }

  for(let i=0;i<12;i++) {
    const p=findLand(rand(2,w-3),rand(2,h-3),15);

    if(p) addEntity(Math.random()<.6?'rabbit':'wolf',p.x,p.y,{});
  }

  camera={x:0,y:0};
  zoom=1;
  undoStack=[];
  redoStack=[];

  updateUI();
  render();
}

function findLand(x,y,r=8) {
  for(let i=0;i<180;i++) {
    const xx=clamp(x+rand(-r,r),1,mapWidth-2);
    const yy=clamp(y+rand(-r,r),1,mapHeight-2);
    const t=tileAt(xx,yy);

    if(t&&['grass','forest','sand','road'].includes(t.type)&&!entityAt(xx,yy)&&!buildingAt(xx,yy)) {
      return {x:xx,y:yy};
    }
  }

  return null;
}

function createKingdom(name) {
  const id='k'+Math.random().toString(36).slice(2,9);
  const palette=['#d95d54','#4f9bd7','#d4a83c','#8e6acb','#48a878','#d47cae'];

  const k={
    id,name,
    color:palette[kingdoms.length%palette.length],
    population:0,
    food:25,
    territory:[],
    king:null,
    age:0
  };

  k.relations={};
  k.alliances=[];
  k.wars=[];
  k.morale=75;

  kingdoms.push(k);
  emitEvent('👑 Powstało królestwo: '+name+'.');

  return k;
}

function addEntity(type,x,y,extra={}) {
  if(!inside(x,y)) return null;

  const e={
    id:'e'+Math.random().toString(36).slice(2),
    type,x,y,
    age:0,
    hunger:0,
    health:100,
    energy:100,
    happiness:80,
    moveWait:rand(0,4),
    name:type==='human'?NAMES[rand(0,NAMES.length-1)]:'',
    kingdom:extra.kingdom||null,
    wild:!!extra.wild,
    role:extra.role||null,
    activity:'wędruje',
    alive:true
  };

  entities.push(e);

  if(type==='human'&&e.kingdom) {
    const k=kingdoms.find(k=>k.id===e.kingdom);

    if(k) {
      k.population++;
      if(!k.king) k.king=e.id;
    }
  }

  return e;
}

function addBuilding(type,x,y,kingdomId=null) {
  if(!inside(x,y)||!['grass','forest','sand','road'].includes(tileAt(x,y).type)||buildingAt(x,y)) {
    return null;
  }

  const b={
    id:'b'+Math.random().toString(36).slice(2),
    type,x,y,
    kingdom:kingdomId,
    health:100,
    level:1
  };

  buildings.push(b);
  tileAt(x,y).owner=kingdomId;

  return b;
}

function entityAt(x,y) {
  return entities.find(e=>e.alive&&e.x===x&&e.y===y);
}

function buildingAt(x,y) {
  return buildings.find(b=>b.x===x&&b.y===y);
}

function saveHistory() {
  undoStack.push(JSON.stringify({map,entities,buildings,kingdoms,gold,wood,happiness}));

  if(undoStack.length>25) undoStack.shift();
  redoStack=[];
}

function restoreState(raw) {
  const s=JSON.parse(raw);
  map=s.map;
  entities=s.entities;
  buildings=s.buildings;
  kingdoms=s.kingdoms;
  gold=s.gold;
  wood=s.wood;
  happiness=s.happiness;
  mapHeight=map.length;
  mapWidth=map[0].length;
  updateUI();
  render();
}

function undo() {
  if(!undoStack.length) return notify('Nie ma czego cofnąć.');

  redoStack.push(JSON.stringify({map,entities,buildings,kingdoms,gold,wood,happiness}));
  restoreState(undoStack.pop());
}

function redo() {
  if(!redoStack.length) return notify('Nie ma czego ponowić.');

  undoStack.push(JSON.stringify({map,entities,buildings,kingdoms,gold,wood,happiness}));
  restoreState(redoStack.pop());
}

function setTool(t) {
  currentTool=t;
  document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('active',b.dataset.tool===t));
  notify('Wybrano moc: '+toolName(t));
}

function toolName(t) {
  const names={
    grass:'Trawa',water:'Woda',sand:'Piasek',forest:'Las',
    mountain:'Góry',snow:'Śnieg',human:'Człowiek',cow:'Krowa',
    sheep:'Owca',wolf:'Wilk',rabbit:'Królik',tree:'Drzewo',
    house:'Dom',village:'Wioska',castle:'Zamek',farm:'Farma',
    road:'Droga',erase:'Gumka',fire:'Ogień',lightning:'Piorun',
    bomb:'Wybuch',heal:'Uzdrowienie',meteor:'Meteoryt',
    tornado:'Tornado',plague:'Zaraza'
  };

  return names[t]||t;
}

function applyBrush(cx,cy,action) {
  const r=Math.floor((brush-1)/2);

  for(let y=cy-r;y<=cy+r;y++) {
    for(let x=cx-r;x<=cx+r;x++) {
      if(inside(x,y)) action(x,y);
    }
  }
}

function useTool(x,y) {
  if(!inside(x,y)) return;

  if(['fire','lightning','bomb','heal','meteor','tornado','plague'].includes(currentTool)) {
    saveHistory();

    if(currentTool==='fire') {
      applyBrush(x,y,(xx,yy)=>{tileAt(xx,yy).fire=100;});
      emitEvent('🔥 Rozprzestrzenił się boski ogień.');
    }

    if(currentTool==='lightning') {
      tileAt(x,y).fire=100;
      entities.filter(e=>Math.abs(e.x-x)<4&&Math.abs(e.y-y)<4).slice(0,5).forEach(e=>e.health-=rand(35,80));
      emitEvent('⚡ Piorun uderzył w świat!');
    }

    if(currentTool==='bomb') {
      applyBrush(x,y,(xx,yy)=>{
        const tt=tileAt(xx,yy);
        tt.type='sand';
        tt.fire=0;
        const e=entityAt(xx,yy);
        if(e) e.health=0;
        const b=buildingAt(xx,yy);
        if(b) b.health=0;
      });

      emitEvent('💥 Potężny wybuch zmienił krajobraz.');
    }

    if(currentTool==='heal') {
      applyBrush(x,y,(xx,yy)=>{
        const e=entityAt(xx,yy);
        if(e) {
          e.health=100;
          e.hunger=0;
          e.infected=0;
        }
        tileAt(xx,yy).fire=0;
      });

      emitEvent('💚 Boska moc uzdrowiła pobliskie istoty.');
    }

    if(currentTool==='meteor') {
      const radius=4;

      for(let yy=y-radius;yy<=y+radius;yy++) {
        for(let xx=x-radius;xx<=x+radius;xx++) {
          if(!inside(xx,yy)) continue;

          const d=Math.hypot(xx-x,yy-y);
          const tt=tileAt(xx,yy);

          if(d<1.6) tt.type='mountain';
          else if(d<radius) tt.type='sand';

          tt.fire=0;

          if(d<radius*.8) {
            const e=entityAt(xx,yy);
            if(e) e.health=0;
            const b=buildingAt(xx,yy);
            if(b) b.health=0;
          }
        }
      }

      emitEvent('☄️ Meteoryt uderzył w krainę!');
    }

    if(currentTool==='tornado') {
      let moved=0;

      entities.filter(e=>e.alive&&Math.abs(e.x-x)<=5&&Math.abs(e.y-y)<=5&&e.type!=='tree').forEach(e=>{
        const p=findLand(x+rand(-7,7),y+rand(-7,7),3);

        if(p) {
          e.x=p.x;
          e.y=p.y;
          e.health-=rand(0,20);
          moved++;
        }
      });

      buildings.filter(b=>Math.abs(b.x-x)<=4&&Math.abs(b.y-y)<=4).forEach(b=>b.health-=rand(15,45));

      emitEvent('🌪️ Tornado przeszedł przez świat. Porwane istoty: '+moved+'.');
    }

    if(currentTool==='plague') {
      let infected=0;

      entities.filter(e=>e.alive&&e.type==='human'&&Math.abs(e.x-x)<=7&&Math.abs(e.y-y)<=7).forEach(e=>{
        e.infected=180;
        e.health-=5;
        infected++;
      });

      emitEvent('🦠 Zaraza dotknęła '+infected+' mieszkańców.');
    }

    cleanDead();
    render();
    updateUI();
    return;
  }

  if(['grass','water','sand','forest','mountain','snow','road'].includes(currentTool)) {
    saveHistory();
    applyBrush(x,y,(xx,yy)=>{
      const tt=tileAt(xx,yy);
      tt.type=currentTool;
      tt.fire=0;
    });

    render();
    updateUI();
    return;
  }

  if(currentTool==='erase') {
    saveHistory();
    applyBrush(x,y,(xx,yy)=>{
      const e=entityAt(xx,yy);
      if(e) killEntity(e);

      const b=buildingAt(xx,yy);
      if(b) buildings=buildings.filter(q=>q!==b);

      tileAt(xx,yy).fire=0;
    });

    render();
    updateUI();
    return;
  }

  if(currentTool==='tree'||SPECIES[currentTool]) {
    saveHistory();

    applyBrush(x,y,(xx,yy)=>{
      if(!entityAt(xx,yy)&&!buildingAt(xx,yy)&&['grass','forest','sand'].includes(tileAt(xx,yy).type)) {
        addEntity(currentTool,xx,yy,{wild:currentTool==='tree'});
      }
    });

    render();
    updateUI();
    return;
  }

  if(['house','farm','castle','village'].includes(currentTool)) {
    saveHistory();

    if(currentTool==='village') {
      const k=createKingdom('Nowa osada '+(kingdoms.length+1));
      addBuilding('castle',x,y,k.id);

      for(let i=0;i<4;i++) {
        const p=findLand(x,y,4);

        if(p) {
          addEntity('human',p.x,p.y,{kingdom:k.id});
          if(i<2) addBuilding('house',p.x+1,p.y,k.id);
        }
      }
    } else {
      addBuilding(currentTool,x,y,nearestKingdom(x,y));
    }

    render();
    updateUI();
    return;
  }
}

function nearestKingdom(x,y) {
  let best=null,dist=Infinity;

  for(const e of entities) {
    if(e.type==='human'&&e.kingdom) {
      const d=Math.abs(e.x-x)+Math.abs(e.y-y);

      if(d<dist) {
        best=e.kingdom;
        dist=d;
      }
    }
  }

  return dist<12?best:null;
}

function killEntity(e) {
  e.alive=false;

  if(e.type==='human'&&e.kingdom) {
    const k=kingdoms.find(k=>k.id===e.kingdom);
    if(k) k.population=Math.max(0,k.population-1);
  }
}

function cleanDead() {
  entities=entities.filter(e=>e.alive&&e.health>0);
  buildings=buildings.filter(b=>b.health>0);
}

function screenToTile(sx,sy) {
  const wx=(sx-canvas.clientWidth/2-camera.x)/zoom+mapWidth*TILE/2;
  const wy=(sy-canvas.clientHeight/2-camera.y)/zoom+mapHeight*TILE/2;

  return {
    x:Math.floor(wx/TILE),
    y:Math.floor(wy/TILE)
  };
}

function tileToScreen(x,y) {
  return {
    x:canvas.clientWidth/2+camera.x+(x*TILE-mapWidth*TILE/2+TILE/2)*zoom,
    y:canvas.clientHeight/2+camera.y+(y*TILE-mapHeight*TILE/2+TILE/2)*zoom
  };
}

function drawTile(x,y,t) {
  const p=tileToScreen(x,y),s=TILE*zoom;

  ctx.fillStyle=TERRAIN[t.type]||TERRAIN.grass;
  ctx.fillRect(p.x-s/2,p.y-s/2,s+1,s+1);

  const seed=(x*928371+y*364479)%997;

  if(t.type==='grass') {
    ctx.fillStyle='#a4d16a';
    ctx.fillRect(p.x-s*.25+(seed%5)*zoom,p.y+s*.1,Math.max(1,zoom),Math.max(1,2*zoom));

    if(seed%11===0) {
      ctx.fillStyle='#e7d77a';
      ctx.fillRect(p.x-s*.2,p.y-s*.1,2*zoom,2*zoom);
    }
  } else if(t.type==='water') {
    ctx.fillStyle='#6cc5db88';
    ctx.fillRect(p.x-s*.28,p.y-s*.12,5*zoom,Math.max(1,zoom));

    if(seed%4===0) ctx.fillRect(p.x+s*.08,p.y+s*.22,4*zoom,Math.max(1,zoom));
  } else if(t.type==='sand') {
    ctx.fillStyle='#f0d998';
    ctx.fillRect(p.x-s*.2,p.y-s*.18,2*zoom,2*zoom);
  } else if(t.type==='mountain') {
    ctx.fillStyle='#555f69';
    ctx.fillRect(p.x-s*.34,p.y-s*.28,s*.68,s*.48);
    ctx.fillStyle='#aab4bb';
    ctx.fillRect(p.x-s*.2,p.y-s*.34,s*.4,s*.18);
    ctx.fillStyle='#e6eceb';
    ctx.fillRect(p.x-s*.09,p.y-s*.34,s*.18,s*.08);
  } else if(t.type==='snow') {
    ctx.fillStyle='#eff8f5';
    ctx.fillRect(p.x-s*.3,p.y-s*.3,s*.6,s*.6);
    ctx.fillStyle='#b8d2d9';
    ctx.fillRect(p.x-s*.3,p.y+s*.2,s*.6,s*.1);
  } else if(t.type==='forest') {
    ctx.fillStyle='#285b3b';
    ctx.fillRect(p.x-s*.3,p.y-s*.25,s*.6,s*.5);
    ctx.fillStyle='#47894c';
    ctx.fillRect(p.x-s*.2,p.y-s*.32,s*.4,s*.45);
  } else if(t.type==='road') {
    ctx.fillStyle='#aa8a5c';
    ctx.fillRect(p.x-s*.5,p.y-s*.18,s,s*.36);
    ctx.fillStyle='#d2b37b';
    ctx.fillRect(p.x-s*.4,p.y-s*.04,s*.8,s*.06);
  }

  if(t.fire>0) {
    ctx.fillStyle=`rgba(255,${Math.floor(70+t.fire)},0,${Math.min(.6,t.fire/160)})`;
    ctx.fillRect(p.x-s/2,p.y-s/2,s,s);

    if(Math.random()<.12) ctx.fillText('🔥',p.x-s*.25,p.y+s*.15);
  }

  if(showGrid) {
    ctx.strokeStyle='#07132630';
    ctx.lineWidth=.6;
    ctx.strokeRect(p.x-s/2,p.y-s/2,s,s);
  }
}

function drawTree(e,p,s) {
  ctx.fillStyle='#68482d';
  ctx.fillRect(p.x-s*.08,p.y-s*.03,s*.16,s*.32);
  ctx.fillStyle='#1e5b39';
  ctx.fillRect(p.x-s*.36,p.y-s*.42,s*.72,s*.48);
  ctx.fillStyle='#348449';
  ctx.fillRect(p.x-s*.28,p.y-s*.52,s*.56,s*.38);
  ctx.fillStyle='#5eaa52';
  ctx.fillRect(p.x-s*.12,p.y-s*.45,s*.24,s*.12);
}

function drawBuilding(b,p,s) {
  const colors={house:'#b86e45',farm:'#bd9a42',castle:'#8b91a6'};
  const c=colors[b.type]||'#b86e45';

  if(b.type==='farm') {
    ctx.fillStyle='#9b7839';
    ctx.fillRect(p.x-s*.43,p.y-s*.3,s*.86,s*.6);
    ctx.fillStyle='#d8bd63';

    for(let i=0;i<4;i++) ctx.fillRect(p.x-s*.35+i*s*.22,p.y-s*.25,s*.07,s*.5);
    return;
  }

  ctx.fillStyle='#513e38';
  ctx.fillRect(p.x-s*.35,p.y-s*.12,s*.7,s*.52);
  ctx.fillStyle=c;
  ctx.fillRect(p.x-s*.32,p.y-s*.38,s*.64,s*.48);
  ctx.fillStyle=b.type==='castle'?'#525b78':'#743e3a';
  ctx.beginPath();
  ctx.moveTo(p.x-s*.42,p.y-s*.35);
  ctx.lineTo(p.x,p.y-s*.68);
  ctx.lineTo(p.x+s*.42,p.y-s*.35);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle='#ffe29a';
  ctx.fillRect(p.x-s*.22,p.y-s*.25,s*.12,s*.13);
  ctx.fillRect(p.x+s*.1,p.y-s*.25,s*.12,s*.13);
  ctx.fillStyle='#473b42';
  ctx.fillRect(p.x-s*.07,p.y-s*.05,s*.14,s*.3);

  if(b.type==='castle') {
    ctx.fillStyle='#adb7c9';
    ctx.fillRect(p.x-s*.4,p.y-s*.65,s*.16,s*.35);
    ctx.fillRect(p.x+s*.24,p.y-s*.65,s*.16,s*.35);
    ctx.fillStyle='#c84f53';
    ctx.fillRect(p.x-s*.38,p.y-s*.72,s*.12,s*.1);
    ctx.fillRect(p.x+s*.26,p.y-s*.72,s*.12,s*.1);
  }
}

function drawEntity(e,p,s) {
  if(e.type==='tree') {
    drawTree(e,p,s);
    return;
  }

  const colors={human:'#e7b28a',cow:'#e8e4d8',sheep:'#e5e5dc',wolf:'#858b98',rabbit:'#c9b49c'};
  const color=colors[e.type]||'#eee';
  const bob=e.type==='human'?Math.sin(animationFrame/8+e.x)*s*.035:0;

  ctx.fillStyle='#172334';
  ctx.fillRect(p.x-s*.2,p.y+s*.08+bob,s*.4,s*.2);
  ctx.fillStyle=color;
  ctx.fillRect(p.x-s*.25,p.y-s*.22+bob,s*.5,s*.4);
  ctx.fillStyle=e.type==='human'?'#543b32':e.type==='wolf'?'#515966':'#c6b9a7';
  ctx.fillRect(p.x-s*.23,p.y-s*.31+bob,s*.46,s*.14);

  if(e.type==='human') {
    ctx.fillStyle='#f5e6ca';
    ctx.fillRect(p.x-s*.17,p.y-s*.05+bob,s*.34,s*.07);
    ctx.fillStyle='#272a32';
    ctx.fillRect(p.x-s*.1,p.y+s*.13+bob,s*.08,s*.17);
    ctx.fillRect(p.x+s*.04,p.y+s*.13+bob,s*.08,s*.17);
  }

  if(e.type==='cow'||e.type==='sheep') {
    ctx.fillStyle='#4b4c52';
    ctx.fillRect(p.x-s*.13,p.y-s*.14,s*.12,s*.12);
    ctx.fillRect(p.x+s*.05,p.y+s*.01,s*.1,s*.1);
  }

  if(e.type==='wolf') {
    ctx.fillStyle='#777f8b';
    ctx.fillRect(p.x-s*.28,p.y-s*.36,s*.16,s*.18);
    ctx.fillRect(p.x+s*.12,p.y-s*.36,s*.16,s*.18);
  }

  if(selected&&selected.kind==='entity'&&selected.id===e.id) {
    ctx.strokeStyle='#ffe66d';
    ctx.lineWidth=Math.max(1,zoom);
    ctx.beginPath();
    ctx.arc(p.x,p.y,s*.43,0,Math.PI*2);
    ctx.stroke();
  }
}

function drawWorld() {
  if(!window.PixelGraphics) return;

  const state={
    ctx,canvas,map,entities,buildings,kingdoms,selected,
    camera,zoom,mapWidth,mapHeight,TILE,showGrid,
    animationFrame,hour,day,season,weather,tick
  };

  window.PixelGraphics.drawScene(state);

  if(window.PixelWorldOverlay) {
    window.PixelWorldOverlay.draw(state);
  }
}

function drawMiniMap() {
  if(!map.length) return;

  const cw=mini.width/mapWidth,ch=mini.height/mapHeight;

  for(let y=0;y<mapHeight;y++) {
    for(let x=0;x<mapWidth;x++) {
      mctx.fillStyle=TERRAIN[map[y][x].type]||'#57994b';
      mctx.fillRect(x*cw,y*ch,Math.ceil(cw),Math.ceil(ch));
    }
  }

  for(const k of kingdoms) {
    mctx.fillStyle=k.color;

    for(const e of entities) {
      if(e.type==='human'&&e.kingdom===k.id) {
        mctx.fillRect(e.x*cw,e.y*ch,Math.max(1,cw*1.5),Math.max(1,ch*1.5));
      }
    }
  }

  const viewW=canvas.clientWidth/zoom/TILE;
  const viewH=canvas.clientHeight/zoom/TILE;
  const centerX=mapWidth/2-camera.x/zoom/TILE;
  const centerY=mapHeight/2-camera.y/zoom/TILE;

  mctx.strokeStyle='#fff';
  mctx.lineWidth=1.5;
  mctx.strokeRect((centerX-viewW/2)*cw,(centerY-viewH/2)*ch,viewW*cw,viewH*ch);
}

function render() {
  if(!canvas.width) return;
  drawWorld();
  drawMiniMap();
}

function resize() {
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const w=canvas.clientWidth,h=canvas.clientHeight;
  canvas.width=Math.floor(w*dpr);
  canvas.height=Math.floor(h*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  render();
}

function selectAt(x,y) {
  if(!inside(x,y)) return;

  const e=entityAt(x,y),b=buildingAt(x,y);

  if(e) selected={kind:'entity',id:e.id,x,y};
  else if(b) selected={kind:'building',id:b.id,x,y};
  else selected={kind:'tile',x,y};

  updateSelected();
  render();
}

function updateSelected() {
  const el=$('selectedInfo');

  if(!selected) {
    el.textContent='Wybierz pole lub istotę na mapie.';
    return;
  }

  const e=selected.kind==='entity'?entities.find(q=>q.id===selected.id):null;
  const b=selected.kind==='building'?buildings.find(q=>q.id===selected.id):null;

  if(e) {
    el.innerHTML=`<b>${SPECIES[e.type]?.icon||'🌳'} ${e.name||toolName(e.type)}</b><br>Pozycja: ${e.x+1}, ${e.y+1}<br>Wiek: ${Math.floor(e.age)} dni<br>Zdrowie: ${Math.max(0,Math.floor(e.health))}%<br>${e.type==='human'?'Głód: '+Math.floor(e.hunger)+'%<br>Energia: '+Math.floor(e.energy)+'%':'Dzika istota'}`;
    return;
  }

  if(b) {
    el.innerHTML=`<b>${toolName(b.type)}</b><br>Pozycja: ${b.x+1}, ${b.y+1}<br>Wytrzymałość: ${b.health}%<br>${b.kingdom?'Należy do królestwa':'Niezależny budynek'}`;
    return;
  }

  const t=tileAt(selected.x,selected.y);
  el.innerHTML=`<b>Pole ${selected.x+1}, ${selected.y+1}</b><br>Biom: ${toolName(t.type)}<br>${t.fire?'🔥 Pożar!':'Spokojny teren'}<br>${t.owner?'Terytorium królestwa':''}`;
}

function updateUI() {
  const humans=entities.filter(e=>e.alive&&e.type==='human').length;
  const animals=entities.filter(e=>e.alive&&['cow','sheep','wolf','rabbit'].includes(e.type)).length;
  const trees=entities.filter(e=>e.alive&&e.type==='tree').length;
  const villages=buildings.filter(b=>b.type==='castle').length;
  const water=map.flat().filter(t=>t.type==='water').length;

  $('gold').textContent=gold.toLocaleString('pl-PL');
  $('wood').textContent=wood;
  $('population').textContent=humans;
  $('kingdoms').textContent=kingdoms.length;

  $('creaturesStat').textContent=entities.filter(e=>e.alive&&e.type!=='tree').length;
  $('villagesStat').textContent=villages;
  $('treesStat').textContent=trees;
  $('animalsStat').textContent=animals;
  $('waterStat').textContent=Math.round(water/(mapWidth*mapHeight)*100)+'%';

  $('dateLabel').textContent=`Dzień ${day} · ${String(hour).padStart(2,'0')}:00`;
  $('clockLabel').textContent=String(hour).padStart(2,'0')+':00';
  $('yearLabel').textContent='Rok '+year;
  $('season').textContent=season;
  $('weather').textContent=weather;

  $('seasonIcon').textContent=season==='Zima'?'❄️':season==='Jesień'?'🍂':season==='Wiosna'?'🌱':'☀️';
  $('weatherIcon').textContent=weather==='Deszczowo'?'🌧️':weather==='Śnieg'?'❄️':weather==='Pochmurno'?'☁️':'☀️';
  $('temperature').textContent=season==='Zima'?'−3°C':season==='Lato'?'24°C':season==='Wiosna'?'15°C':'10°C';
  $('happiness').textContent=Math.round(happiness)+'%';
  $('worldName').textContent=worldName;
  $('worldStatus').textContent=paused?'Symulacja zatrzymana':'Świat symuluje życie';
  $('liveDot').style.background=paused?'#ffbf50':'#48f69b';

  renderKingdoms();
  renderEventLog();

  if(selected) updateSelected();
}

function notify(message) {
  const el=$('toast');
  el.textContent=message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove('show'),2100);
}

function emitEvent(message) {
  eventHistory.unshift({message,time:`D${day} ${String(hour).padStart(2,'0')}:00`});

  if(eventHistory.length>12) eventHistory.length=12;

  renderEventLog();
  notify(message);
}

function renderEventLog() {
  const el=$('eventLog');
  if(!el) return;

  el.replaceChildren();

  if(!eventHistory.length) {
    const empty=document.createElement('div');
    empty.className='event-empty';
    empty.textContent='Świat czeka na pierwsze wydarzenia.';
    el.appendChild(empty);
    return;
  }

  for(const item of eventHistory.slice(0,7)) {
    const row=document.createElement('div');
    row.className='event-item';

    const time=document.createElement('time');
    time.textContent=item.time;

    const text=document.createElement('span');
    text.textContent=item.message;

    row.append(time,text);
    el.appendChild(row);
  }
}

function renderKingdoms() {
  const el=$('kingdomList');
  if(!el) return;

  el.replaceChildren();

  if(!kingdoms.length) {
    const empty=document.createElement('div');
    empty.className='event-empty';
    empty.textContent='Brak królestw.';
    el.appendChild(empty);
    return;
  }

  for(const k of kingdoms.slice(0,6)) {
    const row=document.createElement('div');
    row.className='kingdom-row';

    const swatch=document.createElement('span');
    swatch.className='kingdom-swatch';
    swatch.style.background=k.color;

    const name=document.createElement('span');
    name.textContent=k.name;

    const info=document.createElement('b');
    info.textContent=(entities.filter(e=>e.alive&&e.type==='human'&&e.kingdom===k.id).length)+' 👥';

    row.append(swatch,name,info);
    el.appendChild(row);
  }
}

function passable(x,y) {
  const t=tileAt(x,y);
  return t&&['grass','forest','sand','road','snow'].includes(t.type)&&!t.fire;
}

function moveEntity(e) {
  if(!e.alive||e.type==='tree'||e.type==='human') return;
  if(e.moveWait-->0) return;
  e.moveWait=rand(1,4);

  let options=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];

  if(e.type==='wolf') {
    const prey=entities.find(q=>q.alive&&['rabbit','sheep'].includes(q.type)&&Math.abs(q.x-e.x)+Math.abs(q.y-e.y)<5);

    if(prey) {
      const dx=Math.sign(prey.x-e.x);
      const dy=Math.sign(prey.y-e.y);
      options=[[dx,dy],[dx,0],[0,dy]];

      if(prey.x===e.x&&prey.y===e.y) {
        killEntity(prey);
        e.health=Math.min(100,e.health+15);
      }
    }
  }

  const shuffled=options.sort(()=>Math.random()-.5);

  for(const [dx,dy] of shuffled) {
    const x=e.x+dx,y=e.y+dy;

    if(passable(x,y)&&!entityAt(x,y)&&!buildingAt(x,y)) {
      e.x=x;
      e.y=y;
      break;
    }
  }
}

function spreadFire() {
  for(let y=0;y<mapHeight;y++) {
    for(let x=0;x<mapWidth;x++) {
      const t=tileAt(x,y);

      if(t.fire>0) {
        t.fire-=rand(1,3);

        if(t.type==='forest'&&Math.random()<.12) t.type='grass';

        if(Math.random()<.04) {
          const nx=x+rand(-1,1),ny=y+rand(-1,1),nt=tileAt(nx,ny);
          if(nt&&['forest','grass'].includes(nt.type)) nt.fire=80;
        }

        const e=entityAt(x,y);
        if(e) e.health-=4;

        const b=buildingAt(x,y);
        if(b) b.health-=3;
      }
    }
  }

  cleanDead();
}

function simulationContext() {
  return {
    map,
    entities,
    buildings,
    kingdoms,
    world,
    tick,
    mapWidth,
    mapHeight,
    rand,
    findLand,
    addBuilding,
    addEntity,
    entityAt,
    buildingAt,
    passable,
    killEntity,
    emit:emitEvent,
    get gold(){return gold;},
    set gold(v){gold=v;},
    get wood(){return wood;},
    set wood(v){wood=v;}
  };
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
        const idx=SEASONS.indexOf(season);
        season=SEASONS[(idx+1)%4];

        if(idx===3) year++;

        weather=season==='Zima'?(Math.random()<.7?'Śnieg':'Pochmurno'):WEATHER[rand(0,WEATHER.length-1)];
      }

      dailyEconomy();
    }

    if(tick%2===0) entities.forEach(moveEntity);
    if(tick%3===0) spreadFire();
  }

  if(window.PixelLife) window.PixelLife.step(simulationContext());

  cleanDead();

  if(tick%5===0) updateUI();

  render();
}

function dailyEconomy() {
  for(const k of kingdoms) {
    const people=entities.filter(e=>e.alive&&e.type==='human'&&e.kingdom===k.id);
    k.population=people.length;
    k.food=(k.food||0)+buildings.filter(b=>b.type==='farm'&&b.kingdom===k.id).length*3-people.length;

    if(k.food<0) {
      for(const e of people) e.health-=3;
      happiness=Math.max(20,happiness-2);
    } else {
      happiness=Math.min(100,happiness+.2);
    }
  }

  gold+=entities.filter(e=>e.alive&&e.type==='human').length*2;

  entities.forEach(e=>{
    if(e.alive) e.age+=1;

    if(e.type==='tree'&&Math.random()<.025) {
      const p=findLand(e.x,e.y,2);
      if(p) addEntity('tree',p.x,p.y,{wild:true});
    }
  });

  if(window.PixelLife) window.PixelLife.daily(simulationContext());

  cleanDead();
}

function pointerDown(e) {
  const r=canvas.getBoundingClientRect();
  lastPointer={x:e.clientX-r.left,y:e.clientY-r.top};

  if(e.button===2||e.button===1||spaceDown) {
    panning=true;
    canvas.setPointerCapture(e.pointerId);
    return;
  }

  if(e.button===0) {
    const t=screenToTile(lastPointer.x,lastPointer.y);

    if(!inside(t.x,t.y)) return;

    drawing=true;

    useTool(t.x,t.y);
    selectAt(t.x,t.y);
    canvas.setPointerCapture(e.pointerId);
  }
}

function pointerMove(e) {
  const r=canvas.getBoundingClientRect(),p={x:e.clientX-r.left,y:e.clientY-r.top};

  if(panning) {
    camera.x+=p.x-lastPointer.x;
    camera.y+=p.y-lastPointer.y;
    lastPointer=p;
    render();
    return;
  }

  if(drawing) {
    const t=screenToTile(p.x,p.y);

    if(inside(t.x,t.y)&&(!selected||selected.x!==t.x||selected.y!==t.y)) {
      useTool(t.x,t.y);
      selected={kind:'tile',x:t.x,y:t.y};
    }
  }

  lastPointer=p;
}

function pointerUp() {
  drawing=false;
  panning=false;
}

function zoomAt(delta) {
  const before=zoom;
  zoom=clamp(zoom+delta,.35,3.2);
  if(before!==zoom) render();
}

function centerMap() {
  camera={x:0,y:0};
  zoom=1;
  render();
}

function saveGame() {
  const data={
    version:2,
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
    zoom,
    eventHistory
  };

  try {
    localStorage.setItem('pixelWorldGodSave',JSON.stringify(data));
    notify('💾 Świat został zapisany!');
  } catch(e) {
    notify('Brak miejsca na zapis. Użyj Eksportu.');
  }
}

function loadData(data) {
  if(!data||!Array.isArray(data.map)||!Array.isArray(data.entities)) {
    throw new Error('Nieprawidłowy zapis');
  }

  map=data.map;
  mapHeight=map.length;
  mapWidth=map[0].length;
  entities=data.entities;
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
  eventHistory=Array.isArray(data.eventHistory)?data.eventHistory:[];
  camera={x:0,y:0};
  paused=false;

  updateUI();
  render();
}

function loadGame() {
  const raw=localStorage.getItem('pixelWorldGodSave');

  if(!raw) {
    notify('Nie znaleziono zapisu.');
    return false;
  }

  try {
    loadData(JSON.parse(raw));
    notify('📂 Wczytano świat!');
    return true;
  } catch(e) {
    notify('Nie udało się wczytać zapisu.');
    return false;
  }
}

function exportGame() {
  const data={
    version:2,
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
    zoom,
    eventHistory
  };

  const blob=new Blob([JSON.stringify(data)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');

  a.href=url;
  a.download='pixel-world-'+worldName.toLowerCase().replace(/[^a-z0-9ąćęłńóśźż]+/gi,'-')+'.json';
  a.click();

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
    } catch(e) {
      notify('Plik nie jest prawidłowym zapisem Pixel World.');
    }
  };

  reader.readAsText(file);
}

function startNewWorld() {
  worldName=$('newWorldName').value.trim()||'Nowy Świat';

  const size=Number($('worldSize')?.value||110);
  generateWorld(size,Math.round(size*.73));

  $('welcome').classList.add('hidden');
  $('worldName').textContent=worldName;
  updateUI();
}

// UI events
document.querySelectorAll('[data-tool]').forEach(b=>{
  b.addEventListener('click',()=>setTool(b.dataset.tool));
});

$('brushSize').addEventListener('input',e=>{
  brush=Number(e.target.value);
  $('brushValue').textContent=brush;
});

$('randomWorld').addEventListener('click',()=>{
  if(confirm('Wygenerować nowy świat? Niezapisane zmiany zostaną utracone.')) {
    worldName='Nowy Świat';
    generateWorld(Number($('worldSize').value),Math.round(Number($('worldSize').value)*.73));
    notify('Nowy świat został stworzony!');
  }
});

canvas.addEventListener('pointerdown',pointerDown);
canvas.addEventListener('pointermove',pointerMove);
canvas.addEventListener('pointerup',pointerUp);
canvas.addEventListener('pointercancel',pointerUp);
canvas.addEventListener('contextmenu',e=>e.preventDefault());

canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  zoomAt(e.deltaY<0?.12:-.12);
},{passive:false});

window.addEventListener('keydown',e=>{
  if(e.code==='Space') {
    spaceDown=true;
    e.preventDefault();
  }

  if(e.ctrlKey&&e.key.toLowerCase()==='z') {
    e.preventDefault();
    undo();
  }

  if(e.ctrlKey&&e.key.toLowerCase()==='y') {
    e.preventDefault();
    redo();
  }
});

window.addEventListener('keyup',e=>{
  if(e.code==='Space') spaceDown=false;
});

$('zoomIn').onclick=()=>zoomAt(.18);
$('zoomOut').onclick=()=>zoomAt(-.18);
$('centerMap').onclick=centerMap;

$('pauseBtn').onclick=()=>{
  paused=!paused;
  $('pauseBtn').textContent=paused?'▶':'Ⅱ';
  updateUI();
};

$('speedBtn').onclick=()=>{
  speed=speed===1?2:speed===2?4:speed===4?8:1;
  $('speedBtn').textContent='▶ x'+speed;
};

$('stepBtn').onclick=()=>{
  const was=paused;
  paused=false;
  simulationStep();
  paused=was;
  updateUI();
};

$('undoBtn').onclick=undo;
$('redoBtn').onclick=redo;
$('saveBtn').onclick=saveGame;
$('loadBtn').onclick=loadGame;
$('exportBtn').onclick=exportGame;

$('createWorldBtn').onclick=startNewWorld;
$('continueBtn').onclick=()=>{if(loadGame())$('welcome').classList.add('hidden');};

$('settingsBtn').onclick=()=>$('settingsModal').classList.remove('hidden');
$('closeSettings').onclick=()=>$('settingsModal').classList.add('hidden');

$('applySettings').onclick=()=>{
  speed=Number($('simSpeed').value);
  $('speedBtn').textContent='▶ x'+speed;
  showGrid=$('showGrid').value==='true';
  $('settingsModal').classList.add('hidden');
  render();
  notify('Ustawienia zastosowane.');
};

$('importFile').addEventListener('change',e=>importFile(e.target.files[0]));
$('loadBtn').addEventListener('contextmenu',e=>{
  e.preventDefault();
  $('importFile').click();
});

window.addEventListener('resize',resize);

// Initial scene behind the welcome window.
generateWorld(mapWidth,mapHeight);
resize();
setInterval(simulationStep,1000);

function animate() {
  animationFrame++;
  if(animationFrame%3===0) render();
  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
})();
