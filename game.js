(() => {
"use strict";

const $ = id => document.getElementById(id);
const canvas = $("worldCanvas");
const ctx = canvas.getContext("2d");
const mini = $("miniMap");
const mctx = mini.getContext("2d");

const W = 30, H = 24, TW = 58, TH = 29;

let map = [];
let objects = [];
let selected = null;
let tool = "grass";
let camera = {x:0,y:30};
let zoom = 1;
let paused = false;
let speed = 1;
let day = 1;
let hour = 8;
let coins = 1000, wood = 500, gems = 100, happiness = 98;
let season = "Lato", weather = "Słonecznie";
let frame = 0;
let drag = false, pan = false, space = false;
let last = {x:0,y:0};
let undoStack = [], redoStack = [];
let tutorialStep = 0, achieved = false;

const colors = {
  grass:"#64b94e",
  sand:"#e8c879",
  water:"#268ed0",
  mountain:"#8292a8",
  path:"#c69b5d",
  forest:"#438c45"
};

const tutorial = [
  ["Hej! Jestem Piotrek! 👋","Witaj w Pixel World! Chcesz przejść samouczek, żeby szybko poznać podstawy gry?"],
  ["Twórz własny świat","Wybierz narzędzie po lewej i klikaj na mapie. Możesz zmieniać teren, tworzyć jeziora, rzeki i góry."],
  ["Buduj osady","Stawiaj domy, farmy i drogi. Dobrze zaplanowana osada przyciąga nowych mieszkańców."],
  ["Dbaj o mieszkańców","Dodawaj mieszkańców i zwierzęta. Obserwuj statystyki, produkcję, dochód oraz zadowolenie."],
  ["Twoja przygoda!","Zapisuj świat, zmieniaj tempo czasu i rozwijaj krainę. Powodzenia, władco!"]
];

function rand(a,b) {
  return Math.floor(Math.random()*(b-a+1))+a;
}

function tile(t="grass") {
  return {terrain:t,object:null};
}

function count(type) {
  return objects.filter(o=>o.type===type).length;
}

function makeWorld() {
  map = Array.from({length:H},()=>Array.from({length:W},()=>tile()));
  objects = [];

  for(let y=0;y<H;y++) {
    for(let x=0;x<W;x++) {
      let n=Math.random();
      if(n<.07) map[y][x].terrain="forest";
      else if(n<.105) map[y][x].terrain="sand";
      else if(n<.14) map[y][x].terrain="mountain";
    }
  }

  let rx=9;
  for(let y=0;y<H;y++) {
    rx+=rand(-1,1);
    rx=Math.max(5,Math.min(16,rx));
    for(let d=-1;d<=1;d++) {
      if(map[y][rx+d]) map[y][rx+d].terrain="water";
    }
    if(y>5&&y<18&&Math.random()>.45) {
      map[y][rx+2].terrain="sand";
    }
  }

  // Jezioro
  for(let y=2;y<7;y++) {
    for(let x=20;x<27;x++) {
      if((x-23)**2+(y-4)**2<10) map[y][x].terrain="water";
    }
  }

  // Górski grzbiet
  for(let y=1;y<7;y++) {
    for(let x=1;x<9;x++) {
      if(Math.random()>.35) map[y][x].terrain="mountain";
    }
  }

  // Naturalne zadrzewienie
  for(let i=0;i<75;i++) {
    let x=rand(0,W-1), y=rand(0,H-1);
    if(map[y][x].terrain==="grass"&&Math.random()>.35) {
      put("tree",x,y,false);
    }
  }

  // Pierwsza osada i charakterystyczne budowle
  [
    [14,11,"house"],
    [16,10,"house"],
    [17,13,"house"],
    [12,14,"house"],
    [19,12,"farm"],
    [20,14,"farm"],
    [24,17,"lighthouse"],
    [24,5,"castle"],
    [7,9,"windmill"],
    [10,16,"cow"],
    [18,16,"cow"],
    [14,15,"person"],
    [16,14,"person"],
    [18,11,"person"],
    [21,12,"person"]
  ].forEach(a=>put(a[2],a[0],a[1],false));

  coins=1000;
  wood=500;
  gems=100;
  happiness=98;
  day=1;
  hour=8;
  season="Lato";
  weather="Słonecznie";
  camera={x:0,y:35};
  zoom=1;

  update();
  draw();
}

function put(type,x,y,record=true) {
  if(!map[y]?.[x]) return;

  if(record) history();

  if(map[y][x].object) {
    if(record) notify("To miejsce jest już zajęte.");
    return;
  }

  if([
    "house","farm","tree","person","cow",
    "decoration","windmill","lighthouse","castle"
  ].includes(type)) {
    if(map[y][x].terrain==="water"||map[y][x].terrain==="mountain") {
      if(record) notify("Wybierz odpowiedni teren.");
      return;
    }

    const names=["Ala","Jan","Maja","Piotr","Kuba","Ola"];
    const o={
      id:Date.now()+Math.random(),
      type,
      x,
      y,
      name:type==="person"?names[rand(0,names.length-1)]:type,
      happiness:rand(75,100)
    };

    objects.push(o);
    map[y][x].object=o.id;

    if(type==="house") coins=Math.max(0,coins-50);
    if(type==="farm") coins=Math.max(0,coins-35);
    if(type==="tree") wood+=2;
  }

  update();
  draw();

  if(count("person")>=3&&!achieved) {
    achieved=true;
    notify("🏆 Nowe osiągnięcie: Pierwsza osada!");
  }
}

function history() {
  undoStack.push(JSON.stringify({map,objects,coins,wood,gems,happiness}));
  if(undoStack.length>35) undoStack.shift();
  redoStack=[];
}

function restore(s) {
  const d=JSON.parse(s);
  map=d.map;
  objects=d.objects;
  coins=d.coins;
  wood=d.wood;
  gems=d.gems;
  happiness=d.happiness;
  update();
  draw();
}

function undo() {
  if(!undoStack.length) return notify("Nie ma czego cofnąć.");
  redoStack.push(JSON.stringify({map,objects,coins,wood,gems,happiness}));
  restore(undoStack.pop());
}

function redo() {
  if(!redoStack.length) return notify("Nie ma czego ponowić.");
  undoStack.push(JSON.stringify({map,objects,coins,wood,gems,happiness}));
  restore(redoStack.pop());
}

function save() {
  localStorage.setItem("pixelWorldSave",JSON.stringify({
    map,objects,coins,wood,gems,happiness,
    day,hour,season,weather,camera,zoom
  }));
  notify("Świat zapisany! 💾");
}

function load() {
  const s=localStorage.getItem("pixelWorldSave");
  if(!s) {
    notify("Brak zapisanego świata.");
    return;
  }

  try {
    const d=JSON.parse(s);
    map=d.map;
    objects=d.objects;
    coins=d.coins;
    wood=d.wood;
    gems=d.gems;
    happiness=d.happiness;
    day=d.day;
    hour=d.hour;
    season=d.season;
    weather=d.weather;
    camera=d.camera||{x:0,y:0};
    zoom=d.zoom||1;
    update();
    draw();
    notify("Wczytano świat!");
  } catch(e) {
    notify("Nie udało się wczytać zapisu.");
  }
}

function point(x,y) {
  return {
    x:canvas.clientWidth/2+camera.x+(x-y)*TW*.5*zoom,
    y:canvas.clientHeight*.49+camera.y+(x+y)*TH*.5*zoom
  };
}

function toTile(sx,sy) {
  const dx=(sx-canvas.clientWidth/2-camera.x)/(TW*.5*zoom);
  const dy=(sy-canvas.clientHeight*.49-camera.y)/(TH*.5*zoom);
  return {
    x:Math.round((dx+dy)/2),
    y:Math.round((dy-dx)/2)
  };
}

function poly(points,fill,stroke) {
  ctx.beginPath();
  points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));
  ctx.closePath();
  ctx.fillStyle=fill;
  ctx.fill();
  if(stroke) {
    ctx.strokeStyle=stroke;
    ctx.lineWidth=1;
    ctx.stroke();
  }
}

function rect(x,y,w,h,c) {
  ctx.fillStyle=c;
  ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
}

function drawBackdrop(w,h) {
  const g=ctx.createLinearGradient(0,0,0,h);
  g.addColorStop(0,"#4e56b6");
  g.addColorStop(.33,"#f28a9d");
  g.addColorStop(.58,"#ffcb78");
  g.addColorStop(1,"#58a96b");
  ctx.fillStyle=g;
  ctx.fillRect(0,0,w,h);

  const sunX=w*.63, sunY=h*.19;
  ctx.fillStyle="#ffe477";
  ctx.beginPath();
  ctx.arc(sunX,sunY,Math.min(w,h)*.055,0,Math.PI*2);
  ctx.fill();
  ctx.shadowColor="#ffe477";
  ctx.shadowBlur=40;
  ctx.fill();
  ctx.shadowBlur=0;

  // Trzy warstwy odległych gór
  for(let layer=0;layer<3;layer++) {
    ctx.beginPath();
    ctx.moveTo(0,h*.48+layer*20);

    for(let x=0;x<=w+80;x+=45) {
      const yy=h*(.34+layer*.045)
        +Math.sin(x*.013+layer*2)*22
        +Math.cos(x*.031)*14;

      ctx.lineTo(x,yy);
      ctx.lineTo(x+20,yy-28-Math.abs(Math.sin(x*.17+layer))*15);
    }

    ctx.lineTo(w,h);
    ctx.lineTo(0,h);
    ctx.closePath();
    ctx.fillStyle=["#354b8e","#315e77","#28764e"][layer];
    ctx.fill();
  }

  // Chmury
  for(let i=0;i<12;i++) {
    const x=(i*167+frame*.12)%(w+130)-60;
    const y=25+(i%4)*25;
    rect(x,y,48,9,"#ffd9e7aa");
    rect(x+10,y-7,25,9,"#ffe8efaa");
  }
}

function drawTile(x,y) {
  const t=map[y]?.[x];
  if(!t) return;

  const p=point(x,y);
  const z=zoom,w=TW*z,h=TH*z;

  poly([
    [p.x,p.y-h/2],
    [p.x+w/2,p.y],
    [p.x,p.y+h/2],
    [p.x-w/2,p.y]
  ],colors[t.terrain]||colors.grass,"#254f4966");

  if(t.terrain==="water") {
    rect(p.x-10*z,p.y-2*z,19*z,2*z,"#a5efff");
    rect(p.x+5*z,p.y+5*z,9*z,1*z,"#b5f5ff88");
  }

  if(t.terrain==="mountain") drawMountain(p);
  if(t.terrain==="forest") drawTree(p,.78);

  if(t.terrain==="path") {
    rect(p.x-8*z,p.y-1*z,16*z,2*z,"#e6c27a");
  }

  if(t.object) {
    const o=objects.find(o=>o.id===t.object);
    if(o) drawObject(o,p);
  }

  if(selected&&selected.x===x&&selected.y===y) {
    poly([
      [p.x,p.y-h/2],
      [p.x+w/2,p.y],
      [p.x,p.y+h/2],
      [p.x-w/2,p.y]
    ],"#fff4a322","#fff36a");
  }
}

function drawMountain(p) {
  const z=zoom;
  poly([
    [p.x-22*z,p.y],
    [p.x-5*z,p.y-38*z],
    [p.x+20*z,p.y]
  ],"#66758d","#34445f");

  poly([
    [p.x-5*z,p.y-38*z],
    [p.x+4*z,p.y-23*z],
    [p.x-1*z,p.y-26*z],
    [p.x-9*z,p.y-18*z]
  ],"#f5f4e8");

  poly([
    [p.x+4*z,p.y-23*z],
    [p.x+20*z,p.y]
  ],"#8898ad");
}

function drawTree(p,s=1) {
  const z=zoom*s;
  rect(p.x-3*z,p.y-13*z,7*z,17*z,"#74452a");

  poly([
    [p.x,p.y-48*z],
    [p.x-19*z,p.y-17*z],
    [p.x+19*z,p.y-17*z]
  ],"#145b3a","#0d3d2c");

  poly([
    [p.x,p.y-37*z],
    [p.x-16*z,p.y-9*z],
    [p.x+16*z,p.y-9*z]
  ],"#27854b");

  poly([
    [p.x,p.y-26*z],
    [p.x-12*z,p.y-3*z],
    [p.x+12*z,p.y-3*z]
  ],"#48a84c");

  rect(p.x-9*z,p.y-27*z,4*z,3*z,"#7bd15a");
}

function drawHouse(p) {
  const z=zoom;

  poly([
    [p.x-17*z,p.y-20*z],
    [p.x,p.y-37*z],
    [p.x+19*z,p.y-20*z]
  ],"#773e42","#3b2338");

  rect(p.x-14*z,p.y-21*z,28*z,21*z,"#bd7950");
  rect(p.x-5*z,p.y-12*z,10*z,12*z,"#553c38");
  rect(p.x-12*z,p.y-16*z,5*z,6*z,"#ffe18a");
  rect(p.x+7*z,p.y-16*z,5*z,6*z,"#ffe18a");
  rect(p.x-19*z,p.y-22*z,38*z,3*z,"#e7a35f");
  rect(p.x+9*z,p.y-35*z,5*z,13*z,"#854b3d");
}

function drawFarm(p) {
  const z=zoom;
  rect(p.x-23*z,p.y-8*z,46*z,11*z,"#9b682f");

  for(let i=-17;i<22;i+=8) {
    rect(p.x+i*z,p.y-9*z,3*z,12*z,"#e7c04e");
    rect(p.x+(i+3)*z,p.y-9*z,2*z,12*z,"#557b37");
  }
}

function drawPerson(p) {
  const z=zoom;
  const b=Math.sin(frame/8+p.x)*1.5*z;

  rect(p.x-4*z,p.y-25*z+b,8*z,8*z,"#f0b38b");
  rect(p.x-6*z,p.y-28*z+b,12*z,5*z,"#573523");
  rect(p.x-6*z,p.y-16*z+b,12*z,14*z,["#3478d1","#b84fa2","#d36a3f"][Math.abs(Math.floor(p.x))%3]);
  rect(p.x-5*z,p.y-3*z+b,4*z,9*z,"#24263c");
  rect(p.x+2*z,p.y-3*z+b,4*z,9*z,"#24263c");
}

function drawCow(p) {
  const z=zoom;
  rect(p.x-13*z,p.y-15*z,25*z,13*z,"#f5f0e2");
  rect(p.x-8*z,p.y-13*z,7*z,6*z,"#363449");
  rect(p.x+5*z,p.y-9*z,6*z,5*z,"#363449");
  rect(p.x+10*z,p.y-13*z,8*z,8*z,"#f2d5c1");
  rect(p.x+13*z,p.y-10*z,5*z,3*z,"#b87979");
  rect(p.x-9*z,p.y-3*z,3*z,8*z,"#55433b");
  rect(p.x+6*z,p.y-3*z,3*z,8*z,"#55433b");
}

function drawCastle(p) {
  const z=zoom;
  rect(p.x-25*z,p.y-42*z,50*z,42*z,"#a7a4bd");
  rect(p.x-31*z,p.y-49*z,15*z,49*z,"#777eaa");
  rect(p.x+16*z,p.y-49*z,15*z,49*z,"#777eaa");
  rect(p.x-8*z,p.y-59*z,16*z,59*z,"#8e91b4");

  for(const x of [-31,16,-8]) {
    rect(p.x+x*z,p.y-59*z,15*z,8*z,"#4b5488");
    rect(p.x+(x+5)*z,p.y-70*z,5*z,12*z,"#b4a9d0");
  }

  rect(p.x-5*z,p.y-17*z,10*z,17*z,"#493d58");
  rect(p.x-20*z,p.y-33*z,7*z,9*z,"#ffe18b");
  rect(p.x+13*z,p.y-33*z,7*z,9*z,"#ffe18b");
}

function drawWindmill(p) {
  const z=zoom;
  rect(p.x-7*z,p.y-29*z,14*z,29*z,"#bd8050");
  rect(p.x-11*z,p.y-32*z,22*z,5*z,"#e2bd82");

  const a=frame*.015;
  for(let i=0;i<4;i++) {
    const ang=a+i*Math.PI/2;
    ctx.save();
    ctx.translate(p.x,p.y-34*z);
    ctx.rotate(ang);
    rect(-2*z,-28*z,4*z,27*z,"#e8d5b5");
    rect(-7*z,-28*z,14*z,7*z,"#794b48");
    ctx.restore();
  }

  rect(p.x-3*z,p.y-37*z,6*z,6*z,"#7e5146");
}

function drawLighthouse(p) {
  const z=zoom;

  poly([
    [p.x-9*z,p.y],
    [p.x-5*z,p.y-48*z],
    [p.x+7*z,p.y-48*z],
    [p.x+11*z,p.y]
  ],"#eee5d4","#6b6176");

  rect(p.x-9*z,p.y-34*z,18*z,7*z,"#d94f53");
  rect(p.x-8*z,p.y-47*z,16*z,5*z,"#ba4a52");
  rect(p.x-10*z,p.y-54*z,20*z,7*z,"#473c60");
  rect(p.x-5*z,p.y-62*z,10*z,8*z,"#ffd36a");
  rect(p.x-12*z,p.y-64*z,24*z,4*z,"#55416a");
}

function drawObject(o,p) {
  if(o.type==="tree") return drawTree(p);
  if(o.type==="house") return drawHouse(p);
  if(o.type==="farm") return drawFarm(p);
  if(o.type==="person") return drawPerson(p);
  if(o.type==="cow") return drawCow(p);
  if(o.type==="castle") return drawCastle(p);
  if(o.type==="windmill") return drawWindmill(p);
  if(o.type==="lighthouse") return drawLighthouse(p);

  const z=zoom;
  rect(p.x-10*z,p.y-8*z,20*z,7*z,"#9c7248");
  rect(p.x-8*z,p.y-12*z,16*z,4*z,"#e4b66d");
}

function render() {
  if(!canvas.clientWidth) return;

  const w=canvas.clientWidth;
  const h=canvas.clientHeight;

  ctx.clearRect(0,0,w,h);
  drawBackdrop(w,h);

  for(let sum=0;sum<W+H-1;sum++) {
    for(let y=0;y<H;y++) {
      const x=sum-y;
      if(x>=0&&x<W) drawTile(x,y);
    }
  }

  if(hour<6||hour>=20) {
    ctx.fillStyle="rgba(8,15,45,.35)";
    ctx.fillRect(0,0,w,h);

    for(const o of objects) {
      if(o.type==="house") {
        const p=point(o.x,o.y);
        rect(p.x-11*zoom,p.y-16*zoom,5*zoom,6*zoom,"#ffe78a");
        rect(p.x+6*zoom,p.y-16*zoom,5*zoom,6*zoom,"#ffe78a");
      }
    }
  }

  drawWeather(w,h);
  drawMini();
}

function drawWeather(w,h) {
  if(weather==="Deszczowo"||weather==="Burza") {
    ctx.strokeStyle="#d9f3ff88";

    for(let i=0;i<95;i++) {
      const x=(i*83+frame*3)%(w+20);
      const y=(i*47+frame*5)%(h+20);

      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(x-4,y+12);
      ctx.stroke();
    }
  } else if(weather==="Śnieg") {
    ctx.fillStyle="#fff";

    for(let i=0;i<70;i++) {
      const x=(i*71+Math.sin(frame/20+i)*10)%(w+10);
      const y=(i*53+frame)%(h+10);
      ctx.fillRect(x,y,2,2);
    }
  }
}

function drawMini() {
  const cw=mini.width/W;
  const ch=mini.height/H;

  mctx.clearRect(0,0,mini.width,mini.height);

  for(let y=0;y<H;y++) {
    for(let x=0;x<W;x++) {
      mctx.fillStyle=colors[map[y][x].terrain];
      mctx.fillRect(x*cw,y*ch,cw+1,ch+1);

      if(map[y][x].object) {
        mctx.fillStyle="#ffe48b";
        mctx.fillRect(x*cw+2,y*ch+2,3,3);
      }
    }
  }

  mctx.strokeStyle="#fff";
  mctx.lineWidth=2;
  mctx.strokeRect(mini.width*.25,mini.height*.25,mini.width*.5,mini.height*.5);
}

function draw() {
  render();
}

function paint(x,y) {
  if(!map[y]?.[x]) return;

  const t=map[y][x];

  if(tool==="erase") {
    history();

    if(t.object) {
      objects=objects.filter(o=>o.id!==t.object);
      t.object=null;
    } else {
      t.terrain="grass";
    }

    update();
    draw();
    return;
  }

  if(["tree","house","farm","person","cow","decoration"].includes(tool)) {
    put(tool,x,y);
    return;
  }

  if(tool==="path") {
    history();
    t.terrain="path";
  } else if(colors[tool]) {
    history();
    t.terrain=tool;
  }

  update();
  draw();
}

function down(e) {
  const r=canvas.getBoundingClientRect();
  last={x:e.clientX-r.left,y:e.clientY-r.top};

  if(e.button===2||e.button===1||space) {
    pan=true;
    canvas.setPointerCapture(e.pointerId);
    return;
  }

  if(e.button===0) {
    const t=toTile(last.x,last.y);
    selected=t;
    drag=true;
    paint(t.x,t.y);
    showSelected();
    canvas.setPointerCapture(e.pointerId);
  }
}

function move(e) {
  const r=canvas.getBoundingClientRect();
  const p={x:e.clientX-r.left,y:e.clientY-r.top};

  if(pan) {
    camera.x+=p.x-last.x;
    camera.y+=p.y-last.y;
    last=p;
    draw();
    return;
  }

  if(drag) {
    const t=toTile(p.x,p.y);

    if(t.x!==selected?.x||t.y!==selected?.y) {
      selected=t;
      paint(t.x,t.y);
      showSelected();
    }
  }

  last=p;
}

function up() {
  drag=false;
  pan=false;
}

function zoomBy(v) {
  zoom=Math.max(.55,Math.min(1.7,zoom+v));
  draw();
}

function showSelected() {
  if(!selected||!map[selected.y]?.[selected.x]) return;

  const t=map[selected.y][selected.x];
  const o=objects.find(o=>o.id===t.object);

  $("selectedInfo").textContent=
    `Pole ${selected.x+1}, ${selected.y+1} · ${t.terrain}${o?" · "+o.type:""}`;
}

function update() {
  const people=count("person");
  const build=count("house")+count("farm")+count("castle");
  const trees=count("tree");
  const animals=count("cow");

  $("coins").textContent=coins.toLocaleString("pl-PL");
  $("wood").textContent=wood;
  $("gems").textContent=gems;
  $("population").textContent=people||12;
  $("happiness").textContent=Math.round(happiness)+"%";

  $("statPeople").textContent=people||12;
  $("statBuildings").textContent=build;
  $("statTrees").textContent=trees;
  $("statAnimals").textContent=animals;
  $("production").textContent="+"+(count("farm")*60)+"/d";
  $("income").textContent=people*20+10;

  $("worldDay").textContent=`Dzień ${day} · ${String(hour).padStart(2,"0")}:00`;
  $("dayCount").textContent="Dzień "+day;
  $("season").textContent=season;
  $("weather").textContent=weather;

  const icon=weather==="Deszczowo"?"🌧️":
    weather==="Śnieg"?"❄️":
    weather==="Pochmurno"?"☁️":"☀️";

  $("weatherIcon").textContent=icon;
  $("weatherBig").textContent=icon;

  $("temperature").textContent=season==="Zima"?"−2°C":season==="Lato"?"24°C":"16°C";
  $("temperature2").textContent=$("temperature").textContent;
}

function notify(s) {
  const n=$("notification");
  n.textContent=s;
  n.classList.add("show");
  clearTimeout(notify.timer);
  notify.timer=setTimeout(()=>n.classList.remove("show"),2300);
}

function choose(t) {
  tool=t;
  document.querySelectorAll("[data-tool]").forEach(b=>{
    b.classList.toggle("active",b.dataset.tool===t);
  });
  notify("Wybrano narzędzie: "+t);
}

function openTutorial() {
  tutorialStep=0;
  showTutorial();
  $("tutorialOverlay").classList.remove("hidden");
}

function showTutorial() {
  $("tutorialProgress").textContent=`Krok ${tutorialStep+1} z ${tutorial.length}`;
  $("tutorialTitle").textContent=tutorial[tutorialStep][0];
  $("tutorialMessage").textContent=tutorial[tutorialStep][1];

  $("tutorialNext").innerHTML=tutorialStep===0
    ?"▶ Rozpocznij samouczek<br><small>Poznaj świat gry!</small>"
    :tutorialStep===tutorial.length-1
      ?"🚀 Zaczynamy!"
      :"▶ Dalej";
}

function closeTutorial() {
  $("tutorialOverlay").classList.add("hidden");
}

function nextTutorial() {
  if(tutorialStep<tutorial.length-1) {
    tutorialStep++;
    showTutorial();
  } else {
    closeTutorial();
  }
}

function newWorld() {
  makeWorld();
  undoStack=[];
  redoStack=[];
  notify("Nowa kraina została wygenerowana!");
}

canvas.addEventListener("pointerdown",down);
canvas.addEventListener("pointermove",move);
canvas.addEventListener("pointerup",up);
canvas.addEventListener("pointercancel",up);
canvas.addEventListener("contextmenu",e=>e.preventDefault());

canvas.addEventListener("wheel",e=>{
  e.preventDefault();
  zoomBy(e.deltaY<0?.08:-.08);
},{passive:false});

window.addEventListener("keydown",e=>{
  if(e.code==="Space") {
    space=true;
    e.preventDefault();
  }
  if(e.ctrlKey&&e.key.toLowerCase()==="z") undo();
  if(e.ctrlKey&&e.key.toLowerCase()==="y") redo();
});

window.addEventListener("keyup",e=>{
  if(e.code==="Space") space=false;
});

document.querySelectorAll("[data-tool]").forEach(b=>{
  b.addEventListener("click",()=>choose(b.dataset.tool));
});

$("zoomIn").onclick=()=>zoomBy(.12);
$("zoomOut").onclick=()=>zoomBy(-.12);

$("centerMap").onclick=()=>{
  camera={x:0,y:35};
  zoom=1;
  draw();
};

$("saveBtn").onclick=save;
$("undoBtn").onclick=undo;
$("redoBtn").onclick=redo;

$("pauseBtn").onclick=()=>{
  paused=!paused;
  $("pauseBtn").textContent=paused?"▶ Wznów":"Ⅱ Pauza";
};

$("speedBtn").onclick=()=>{
  speed=speed%3+1;
  $("speedBtn").textContent="» x"+speed;
};

$("exitBtn").onclick=newWorld;

$("missionsBtn").onclick=()=>{
  notify("Misja: zbuduj 3 domy i zaproś 5 mieszkańców!");
};

$("achievementsBtn").onclick=()=>{
  notify(achieved
    ?"🏆 Osiągnięcie: Pierwsza osada"
    :"Zbuduj osadę, aby zdobyć pierwsze osiągnięcie!");
};

$("tutorialNext").onclick=nextTutorial;
$("tutorialSkip").onclick=closeTutorial;
$("tutorialClose").onclick=closeTutorial;

$("settingsBtn").onclick=()=>{
  $("settingsModal").classList.remove("hidden");
};

$("settingsClose").onclick=()=>{
  $("settingsModal").classList.add("hidden");
};

$("settingsDone").onclick=()=>{
  $("worldName").textContent=$("worldNameInput").value||"Moja kraina";
  speed=Number($("simulationSpeed").value);
  $("speedBtn").textContent="» x"+speed;
  $("settingsModal").classList.add("hidden");
  notify("Ustawienia zapisane");
};

document.querySelectorAll("[data-resource]").forEach(b=>{
  b.onclick=()=>{
    const k=b.dataset.resource;
    if(k==="coins") coins+=100;
    if(k==="wood") wood+=50;
    if(k==="gems") gems+=10;
    update();
    notify("Dodano zasoby");
  };
});

function advance() {
  if(paused) return;

  hour+=speed;

  if(hour>=24) {
    hour%=24;
    day++;

    const ss=["Wiosna","Lato","Jesień","Zima"];
    season=ss[Math.floor((day-1)/7)%4];

    const options=["Słonecznie","Pochmurno","Deszczowo","Wietrznie"];
    if(season==="Zima") options.push("Śnieg");
    weather=options[rand(0,options.length-1)];

    coins+=count("person")*5+10;
    happiness=Math.max(65,Math.min(100,happiness+rand(-2,1)));
  }

  update();
}

function resize() {
  const dpr=Math.min(devicePixelRatio||1,2);
  const w=canvas.clientWidth;
  const h=canvas.clientHeight;

  canvas.width=Math.floor(w*dpr);
  canvas.height=Math.floor(h*dpr);

  ctx.setTransform(dpr,0,0,dpr,0,0);
  draw();
}

function loop() {
  frame++;
  if(frame%2===0) draw();
  requestAnimationFrame(loop);
}

// Start gry
makeWorld();
resize();
window.addEventListener("resize",resize);
setInterval(advance,20000);
requestAnimationFrame(loop);
setTimeout(openTutorial,450);

})();
