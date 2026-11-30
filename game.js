
(() => {
"use strict";

/* =========================================================
   PIXEL WORLD 0.3 — LIVING WORLD
   Residents: autonomous movement, daily routine, pathfinding
========================================================= */

const $ = id => document.getElementById(id);
const canvas = $("worldCanvas");
const ctx = canvas.getContext("2d");
const mini = $("miniMap");
const mctx = mini.getContext("2d");

const W = 28, H = 22, TW = 64, TH = 32;

const terrainColors = {
  grass:"#69bd58", sand:"#e4c77c", water:"#258fca",
  mountain:"#8996a7", forest:"#39834b", path:"#c5a16c"
};

const icons = {
  tree:"🌳", house:"🏠", farm:"🌾", person:"🧑",
  cow:"🐄", decoration:"🪑"
};

const residentNames = [
  "Jan Kowalski","Anna Nowak","Piotr Zieliński",
  "Maria Wiśniewska","Adam Wójcik","Kasia Lewandowska",
  "Tomasz Mazur","Ola Kaczmarek","Michał Dąbrowski",
  "Zofia Król","Mateusz Wieczorek","Julia Pawlak",
  "Filip Kamiński","Natalia Sikora","Bartek Woźniak"
];

let map = [];
let objects = [];

let currentTool = "grass";
let camera = {x:0,y:0};
let zoom = 1;
let selected = null;

let drawing = false;
let panning = false;
let spaceDown = false;
let lastPointer = {x:0,y:0};

let paused = false;
let speed = 1;
let day = 1;

let coins = 1000;
let wood = 500;
let gems = 100;
let happiness = 98;

let weather = "Słonecznie";
let season = "Lato";
let worldName = "Nowa Kraina";

let undoStack = [];
let redoStack = [];

let tutorialStep = 0;
let notificationTimer;
let animFrame = 0;
let hasShownAchievement = false;
let clock = 8; // Godzina świata: 8:00
let simulationTick = 0;

const tutorialSteps = [
  ["Hej! Jestem Piotrek! 👋",
   "Witaj w Pixel World! To Twój własny świat. Możesz tworzyć krainy, budować miasta i obserwować, jak rozwija się Twoja cywilizacja."],
  ["Stwórz własny teren",
   "Po lewej znajdziesz narzędzia do edycji mapy. Wybierz trawę, piasek, góry lub las, a następnie klikaj albo przeciągaj po mapie."],
  ["Woda i rzeki",
   "Wybierz narzędzie Woda i narysuj rzekę. Możesz stworzyć jezioro, zatokę albo krętą rzekę."],
  ["Buduj i zaludniaj",
   "Stawiaj domy, farmy, drzewa, mieszkańców i zwierzęta. Twoi mieszkańcy zaczynają się poruszać i żyć własnym życiem!"],
  ["Twój świat, Twoje zasady!",
   "Zapisuj swoje światy, przybliżaj mapę i obserwuj upływ dni. To dopiero początek przygody!"]
];

/* ======================== MAP ======================== */

function tile(terrain="grass") {
  return {terrain, object:null};
}

function createEmptyMap() {
  map = Array.from({length:H},()=>Array.from({length:W},()=>tile())));
  objects = [];
  day = 1;
  clock = 8;
  selected = null;
  updateStats();
  render();
}

function generateWorld() {
  createEmptyMap();

  for(let y=0;y<H;y++){
    for(let x=0;x<W;x++){
      const r=Math.random();
      if(r<.055) map[y][x].terrain="sand";
      else if(r<.12) map[y][x].terrain="forest";
      else if(r<.16) map[y][x].terrain="mountain";
    }
  }

  let rx=6;
  for(let y=0;y<H;y++){
    rx+=Math.floor(Math.random()*3)-1;
    rx=Math.max(2,Math.min(W-3,rx));
    for(let o=-1;o<=1;o++){
      if(map[y][rx+o]) map[y][rx+o].terrain="water";
    }
  }

  for(let i=0;i<5;i++){
    const cx=2+Math.floor(Math.random()*(W-4));
    const cy=2+Math.floor(Math.random()*(H-4));

    for(let yy=-1;yy<=1;yy++){
      for(let xx=-1;xx<=1;xx++){
        if(map[cy+yy]?.[cx+xx] && Math.random()>.25)
          map[cy+yy][cx+xx].terrain="water";
      }
    }
  }

  const cx=18, cy=10;
  placeObject("house",cx,cy,false);
  placeObject("farm",cx+2,cy,false);
  placeObject("person",cx-1,cy+1,false);
  placeObject("person",cx+1,cy+2,false);
  placeObject("tree",cx+3,cy+2,false);
  placeObject("cow",cx+2,cy+3,false);
  placeObject("tree",cx-3,cy-2,false);

  notify("Twoja kraina jest gotowa!");
  updateStats();
  render();
}

/* ======================== OBJECTS ======================== */

function placeObject(type,x,y,record=true) {
  if(!map[y]?.[x]) return;

  if(["water","mountain"].includes(map[y][x].terrain)){
    notify("Nie można postawić obiektu na tym terenie.");
    return;
  }

  if(map[y][x].object){
    notify("To pole jest już zajęte.");
    return;
  }

  if(record) saveHistory();

  const name=type==="person"
    ?residentNames[Math.floor(Math.random()*residentNames.length)]
    :"";

  const obj={
    id:Date.now()+Math.random(),
    type,x,y,name,
    age:type==="person"?18+Math.floor(Math.random()*45):null,
    happiness:75+Math.floor(Math.random()*26),
    status:type==="person"?"Odpoczywa":"",

    // Dane mieszkańca
    home:null,
    destination:null,
    path:[],
    moveTimer:0,
    walkPhase:Math.random()*10
  };

  map[y][x].object=obj.id;
  objects.push(obj);

  if(type==="house") coins=Math.max(0,coins-50);
  if(type==="farm") coins=Math.max(0,coins-35);
  if(type==="tree") wood+=2;

  updateStats();
  render();
  checkAchievement();
}

function removeObject(x,y) {
  const id=map[y]?.[x]?.object;
  if(!id) return;

  objects=objects.filter(o=>o.id!==id);
  map[y][x].object=null;
}

function getObjectAt(x,y) {
  const id=map[y]?.[x]?.object;
  return objects.find(o=>o.id===id);
}

/* ======================== UNDO / REDO ======================== */

function snapshot() {
  return JSON.stringify({
    map,objects,coins,wood,gems,happiness,day,clock
  });
}

function saveHistory() {
  undoStack.push(snapshot());
  if(undoStack.length>40) undoStack.shift();
  redoStack=[];
}

function restore(s) {
  const d=JSON.parse(s);
  map=d.map;
  objects=d.objects;
  coins=d.coins;
  wood=d.wood;
  gems=d.gems;
  happiness=d.happiness??happiness;
  day=d.day??day;
  clock=d.clock??clock;
  updateStats();
  render();
}

function undo() {
  if(!undoStack.length) return notify("Nie ma czego cofnąć.");
  redoStack.push(snapshot());
  restore(undoStack.pop());
  notify("Cofnięto zmianę.");
}

function redo() {
  if(!redoStack.length) return notify("Nie ma czego ponowić.");
  undoStack.push(snapshot());
  restore(redoStack.pop());
  notify("Ponowiono zmianę.");
}

/* ======================== SAVE / LOAD ======================== */

function saveWorld() {
  const data={
    version:3,worldName,map,objects,day,clock,coins,wood,gems,
    happiness,weather,season,camera,zoom
  };

  try{
    localStorage.setItem("pixelWorldSave",JSON.stringify(data));
    notify("Świat został zapisany! 💾");
  }catch(e){
    notify("Nie udało się zapisać świata.");
  }
}

function loadWorld() {
  try{
    const raw=localStorage.getItem("pixelWorldSave");
    if(!raw){
      notify("Nie znaleziono zapisu.");
      return false;
    }

    const d=JSON.parse(raw);

    if(!Array.isArray(d.map)||d.map.length!==H||
       d.map.some(r=>!Array.isArray(r)||r.length!==W)){
      notify("Zapis ma nieprawidłowy format.");
      return false;
    }

    map=d.map;
    objects=d.objects||[];
    worldName=d.worldName||"Nowa Kraina";
    day=d.day||1;
    clock=d.clock??8;
    coins=d.coins??1000;
    wood=d.wood??500;
    gems=d.gems??100;
    happiness=d.happiness??98;
    weather=d.weather||"Słonecznie";
    season=d.season||"Lato";
    camera=d.camera||{x:0,y:0};
    zoom=d.zoom||1;

    $("worldNameInput").value=worldName;
    updateStats();
    render();
    notify("Wczytano zapisany świat!");
    return true;
  }catch(e){
    notify("Nie udało się odczytać zapisu.");
    return false;
  }
}

/* ======================== CANVAS ======================== */

function resizeCanvas() {
  const r=canvas.getBoundingClientRect();
  const dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.max(1,Math.floor(r.width*dpr));
  canvas.height=Math.max(1,Math.floor(r.height*dpr));
  ctx.setTransform(dpr,0,0,dpr,0,0);
  render();
}

function pos(x,y) {
  return {
    x:canvas.clientWidth/2+camera.x+(x-y)*TW/2*zoom,
    y:canvas.clientHeight/2+camera.y+(x+y)*TH/2*zoom
  };
}

function screenToTile(sx,sy) {
  const dx=(sx-canvas.clientWidth/2-camera.x)/zoom;
  const dy=(sy-canvas.clientHeight/2-camera.y)/zoom;
  const sum=dy/(TH/2), diff=dx/(TW/2);
  return {x:Math.round((sum+diff)/2),y:Math.round((sum-diff)/2)};
}

function polygon(points,fill,stroke=null) {
  ctx.beginPath();
  points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.closePath();
  ctx.fillStyle=fill;
  ctx.fill();
  if(stroke){
    ctx.strokeStyle=stroke;
    ctx.stroke();
  }
}

/* ======================== GRAPHICS ======================== */

function drawTile(x,y) {
  const t=map[y]?.[x];
  if(!t) return;

  const p=pos(x,y),w=TW*zoom,h=TH*zoom;

  polygon([
    {x:p.x,y:p.y-h/2},
    {x:p.x+w/2,y:p.y},
    {x:p.x,y:p.y+h/2},
    {x:p.x-w/2,y:p.y}
  ],terrainColors[t.terrain]||terrainColors.grass,"#285b4a66");

  if(t.terrain==="water"){
    ctx.fillStyle=`rgba(190,245,255,${.18+Math.sin(animFrame/18+x+y)*.08})`;
    ctx.fillRect(p.x-10*zoom,p.y-2*zoom,20*zoom,2*zoom);
  }

  if(t.terrain==="mountain"){
    polygon([
      {x:p.x-12*zoom,y:p.y-2*zoom},
      {x:p.x,y:p.y-23*zoom},
      {x:p.x+15*zoom,y:p.y-2*zoom}
    ],"#aebdca","#657487");

    polygon([
      {x:p.x-3*zoom,y:p.y-17*zoom},
      {x:p.x,y:p.y-23*zoom},
      {x:p.x+5*zoom,y:p.y-16*zoom}
    ],"#f2f5f8");
  }

  if(t.terrain==="forest") drawTree(p,zoom*.75);

  if(t.object){
    const o=objects.find(a=>a.id===t.object);
    if(o) drawObject(o,p);
  }

  if(selected&&selected.x===x&&selected.y===y){
    ctx.beginPath();
    ctx.moveTo(p.x,p.y-h/2);
    ctx.lineTo(p.x+w/2,p.y);
    ctx.lineTo(p.x,p.y+h/2);
    ctx.lineTo(p.x-w/2,p.y);
    ctx.closePath();
    ctx.strokeStyle="#fff36a";
    ctx.lineWidth=3;
    ctx.stroke();
  }
}

function drawTree(p,s=1) {
  const z=zoom*s;
  ctx.fillStyle="#68462e";
  ctx.fillRect(p.x-3*z,p.y-12*z,6*z,15*z);

  polygon([
    {x:p.x,y:p.y-39*z},
    {x:p.x-17*z,y:p.y-13*z},
    {x:p.x+17*z,y:p.y-13*z}
  ],"#17623e");

  polygon([
    {x:p.x,y:p.y-30*z},
    {x:p.x-14*z,y:p.y-8*z},
    {x:p.x+14*z,y:p.y-8*z}
  ],"#2b914d");

  ctx.fillStyle="#53b95b";
  ctx.fillRect(p.x-3*z,p.y-28*z,5*z,4*z);
}

function drawHouse(p) {
  const z=zoom;
  ctx.fillStyle="#8d4c32";
  ctx.fillRect(p.x-15*z,p.y-24*z,30*z,22*z);

  polygon([
    {x:p.x-20*z,y:p.y-23*z},
    {x:p.x,y:p.y-42*z},
    {x:p.x+20*z,y:p.y-23*z}
  ],"#a74438","#5a2c39");

  ctx.fillStyle="#ffd36a";
  ctx.fillRect(p.x-9*z,p.y-16*z,7*z,8*z);
  ctx.fillRect(p.x+5*z,p.y-16*z,7*z,8*z);

  ctx.fillStyle="#57352c";
  ctx.fillRect(p.x-3*z,p.y-12*z,7*z,10*z);
}

function drawFarm(p) {
  const z=zoom;
  ctx.fillStyle="#b47b31";
  ctx.fillRect(p.x-19*z,p.y-7*z,38*z,12*z);
  ctx.strokeStyle="#f5d16b";
  ctx.lineWidth=2*z;

  for(let i=-13;i<=13;i+=8){
    ctx.beginPath();
    ctx.moveTo(p.x+i*z,p.y-6*z);
    ctx.lineTo(p.x+i*z+5*z,p.y+4*z);
    ctx.stroke();
  }
}

function drawPerson(o,p) {
  const z=zoom;
  const bob=Math.sin(animFrame/5+o.walkPhase)*1.5*z;
  const sleeping=o.status==="Śpi";

  // Cień
  ctx.fillStyle="#12232b66";
  ctx.beginPath();
  ctx.ellipse(p.x,p.y+2*z,9*z,3*z,0,0,Math.PI*2);
  ctx.fill();

  // Głowa
  ctx.fillStyle="#e9b38e";
  ctx.fillRect(p.x-4*z,p.y-24*z+bob,8*z,8*z);

  // Włosy
  ctx.fillStyle="#51362c";
  ctx.fillRect(p.x-5*z,p.y-27*z+bob,10*z,5*z);

  // Tułów
  ctx.fillStyle=o.shirt||"#2877c7";
  ctx.fillRect(p.x-6*z,p.y-16*z+bob,12*z,13*z);

  // Ręce
  ctx.fillStyle="#e9b38e";
  ctx.fillRect(p.x-9*z,p.y-15*z+bob,3*z,9*z);
  ctx.fillRect(p.x+6*z,p.y-15*z+bob,3*z,9*z);

  // Nogi
  ctx.fillStyle="#20283b";
  if(!sleeping){
    const step=Math.sin(animFrame/3+o.walkPhase)*3*z;
    ctx.fillRect(p.x-5*z,p.y-4*z+bob,4*z,8*z+step);
    ctx.fillRect(p.x+2*z,p.y-4*z+bob,4*z,8*z-step);
  }else{
    ctx.fillRect(p.x-5*z,p.y-4*z+bob,4*z,7*z);
    ctx.fillRect(p.x+2*z,p.y-4*z+bob,4*z,7*z);
  }

  // Ikona statusu nad głową
  if(zoom>.7){
    const statusIcons={
      "Idzie":"💭",
      "Pracuje":"🌾",
      "Odpoczywa":"💤",
      "Śpi":"💤",
      "Wraca do domu":"🏠",
      "Spaceruje":"🚶"
    };
    const icon=statusIcons[o.status];
    if(icon){
      ctx.font=`${11*z}px sans-serif`;
      ctx.textAlign="center";
      ctx.fillText(icon,p.x,p.y-35*z);
    }
  }
}

function drawObject(o,p) {
  if(o.type==="tree"){drawTree(p);return;}
  if(o.type==="house"){drawHouse(p);return;}
  if(o.type==="farm"){drawFarm(p);return;}
  if(o.type==="person"){drawPerson(o,p);return;}

  if(o.type==="cow"){
    const z=zoom;
    ctx.fillStyle="#f4eee0";
    ctx.fillRect(p.x-12*z,p.y-14*z,24*z,12*z);
    ctx.fillStyle="#3d3540";
    ctx.fillRect(p.x-8*z,p.y-13*z,7*z,6*z);
    ctx.fillRect(p.x+5*z,p.y-9*z,6*z,5*z);
    ctx.fillStyle="#e9b39a";
    ctx.fillRect(p.x+10*z,p.y-10*z,5*z,5*z);
    ctx.fillStyle="#51413a";
    ctx.fillRect(p.x-8*z,p.y-3*z,3*z,7*z);
    ctx.fillRect(p.x+6*z,p.y-3*z,3*z,7*z);
    return;
  }

  ctx.font=`${24*zoom}px sans-serif`;
  ctx.textAlign="center";
  ctx.fillText(icons[o.type]||"✨",p.x,p.y-10*zoom);
}

function render() {
  if(!canvas.clientWidth) return;

  const w=canvas.clientWidth,h=canvas.clientHeight;
  ctx.clearRect(0,0,w,h);

  const sky=ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,"#78b9d8");
  sky.addColorStop(.52,"#b5d9c5");
  sky.addColorStop(1,"#e1d49a");
  ctx.fillStyle=sky;
  ctx.fillRect(0,0,w,h);

  // Chmury
  ctx.fillStyle="#ffffff55";
  for(let i=0;i<7;i++){
    let x=(i*173+animFrame*.12)%(w+100)-50;
    let y=35+(i%3)*24;
    ctx.fillRect(x,y,34,8);
    ctx.fillRect(x+8,y-6,20,8);
  }

  // Wzgórza w tle
  ctx.fillStyle="#6a9c7d";
  ctx.beginPath();
  ctx.moveTo(0,h*.36);
  for(let x=0;x<=w;x+=40)
    ctx.lineTo(x,h*.30+Math.sin(x*.012)*20);
  ctx.lineTo(w,h);
  ctx.lineTo(0,h);
  ctx.fill();

  // Świat izometryczny
  for(let sum=0;sum<W+H-1;sum++){
    for(let y=0;y<H;y++){
      let x=sum-y;
      if(x>=0&&x<W) drawTile(x,y);
    }
  }

  drawMiniMap();
}

/* ======================== MINIMAPA ======================== */

function drawMiniMap() {
  if(!map.length) return;

  const cw=mini.width/W,ch=mini.height/H;
  mctx.clearRect(0,0,mini.width,mini.height);

  for(let y=0;y<H;y++){
    for(let x=0;x<W;x++){
      const t=map[y][x];
      mctx.fillStyle=terrainColors[t.terrain]||"#68b85b";
      mctx.fillRect(x*cw,y*ch,cw+1,ch+1);

      if(t.object){
        mctx.fillStyle="#fff4a4";
        mctx.fillRect(x*cw+2,y*ch+2,3,3);
      }
    }
  }

  mctx.strokeStyle="#fff";
  mctx.lineWidth=2;
  mctx.strokeRect(mini.width*.25,mini.height*.25,mini.width*.5,mini.height*.5);
}

/* ======================== BUILDING / PAINT ======================== */

function paintAt(x,y) {
  if(!map[y]?.[x]) return;

  const t=map[y][x];
  const objectTools=["tree","house","farm","person","cow","decoration"];

  if(objectTools.includes(currentTool)){
    if(!t.object) placeObject(currentTool,x,y);
    return;
  }

  if(currentTool==="erase"){
    if(!t.object&&t.terrain==="grass") return;
    saveHistory();
    if(t.object) removeObject(x,y);
    else t.terrain="grass";
    updateStats();
    render();
    return;
  }

  const terrain=currentTool==="forest"?"forest":currentTool;

  if(terrainColors[terrain]&&t.terrain!==terrain){
    saveHistory();
    t.terrain=terrain;
    render();
    updateStats();
  }
}

/* ======================== POINTER ======================== */

function pointerDown(e) {
  const r=canvas.getBoundingClientRect();
  lastPointer={x:e.clientX-r.left,y:e.clientY-r.top};

  if(e.button===1||e.button===2||spaceDown){
    panning=true;
    canvas.setPointerCapture(e.pointerId);
    return;
  }

  if(e.button===0){
    const t=screenToTile(lastPointer.x,lastPointer.y);
    selected=t;
    drawing=true;
    paintAt(t.x,t.y);
    updateSelected();
    canvas.setPointerCapture(e.pointerId);
  }
}

function pointerMove(e) {
  const r=canvas.getBoundingClientRect();
  const p={x:e.clientX-r.left,y:e.clientY-r.top};

  if(panning){
    camera.x+=p.x-lastPointer.x;
    camera.y+=p.y-lastPointer.y;
    lastPointer=p;
    render();
    return;
  }

  if(drawing){
    const t=screenToTile(p.x,p.y);
    paintAt(t.x,t.y);
  }

  lastPointer=p;
}

function pointerUp() {
  drawing=false;
  panning=false;
}

function zoomAt(d) {
  zoom=Math.max(.45,Math.min(2.1,zoom+d));
  render();
}

/* ======================== SELECTION ======================== */

function updateSelected() {
  if(!selected||!map[selected.y]?.[selected.x]) return;

  const t=map[selected.y][selected.x];
  const o=objects.find(a=>a.id===t.object);

  let s=`Pozycja: ${selected.x+1}, ${selected.y+1}<br>Teren: ${t.terrain}`;

  if(o){
    s+=`<br><b>${icons[o.type]||"✨"} ${o.type}</b>`;

    if(o.type==="person"){
      s+=`<br>Imię: ${o.name}`;
      s+=`<br>Wiek: ${o.age}`;
      s+=`<br>Szczęście: ${o.happiness}%`;
      s+=`<br>Stan: ${o.status}`;
    }
  }else{
    s+="<br>Puste pole";
  }

  $("selectedInfo").innerHTML=s;
  render();
}

/* ======================== RESIDENT AI ======================== */

/*
  A* / BFS path search:
  mieszkańcy szukają przejścia po dostępnych polach,
  omijając wodę, góry i zajęte pola.
*/

function isWalkable(x,y,personId=null) {
  const t=map[y]?.[x];
  if(!t) return false;
  if(["water","mountain"].includes(t.terrain)) return false;

  if(t.object){
    const o=objects.find(a=>a.id===t.object);
    if(o&&o.id!==personId) return false;
  }

  return true;
}

function findPath(sx,sy,tx,ty,personId) {
  const queue=[[sx,sy]];
  const visited=new Set([`${sx},${sy}`]);
  const prev={};
  let found=false;

  const dirs=[[1,0],[-1,0],[0,1],[0,-1]];

  while(queue.length){
    const [x,y]=queue.shift();

    if(x===tx&&y===ty){
      found=true;
      break;
    }

    for(const [dx,dy] of dirs){
      const nx=x+dx,ny=y+dy,key=`${nx},${ny}`;

      if(visited.has(key)||!isWalkable(nx,ny,personId)) continue;

      visited.add(key);
      prev[key]=`${x},${y}`;
      queue.push([nx,ny]);
    }
  }

  if(!found) return [];

  const path=[];
  let key=`${tx},${ty}`;

  while(key!==`${sx},${sy}`){
    const [x,y]=key.split(",").map(Number);
    path.unshift({x,y});
    key=prev[key];
    if(!key) return [];
  }

  return path;
}

function getNearby(type,x,y,maxDistance=8) {
  return objects
    .filter(o=>o.type===type&&Math.abs(o.x-x)+Math.abs(o.y-y)<=maxDistance)
    .sort((a,b)=>
      (Math.abs(a.x-x)+Math.abs(a.y-y))-
      (Math.abs(b.x-x)+Math.abs(b.y-y))
    );
}

function chooseResidentDestination(p) {
  const hour=clock;

  // Noc: powrót do domu
  if(hour>=21||hour<6){
    const houses=getNearby("house",p.x,p.y,15);
    if(houses.length){
      p.status="Wraca do domu";
      return {x:houses[0].x,y:houses[0].y};
    }
  }

  // Dzień: praca przy farmie
  if(hour>=7&&hour<=17&&Math.random()<.6){
    const farms=getNearby("farm",p.x,p.y,12);
    if(farms.length){
      p.status="Pracuje";
      return {x:farms[0].x,y:farms[0].y};
    }
  }

  // Spacer po okolicy
  p.status="Spaceruje";

  for(let i=0;i<20;i++){
    const x=Math.max(0,Math.min(W-1,p.x+Math.floor(Math.random()*9)-4));
    const y=Math.max(0,Math.min(H-1,p.y+Math.floor(Math.random()*9)-4));

    if(isWalkable(x,y,p.id)&&Math.abs(x-p.x)+Math.abs(y-p.y)>=2)
      return {x,y};
  }

  return null;
}

function moveResident(p) {
  if(!p.path||!p.path.length) return;

  const next=p.path.shift();

  // Uwolnij stare pole
  if(map[p.y]?.[p.x]?.object===p.id)
    map[p.y][p.x].object=null;

  // Przesuń mieszkańca
  p.x=next.x;
  p.y=next.y;

  if(map[p.y]?.[p.x])
    map[p.y][p.x].object=p.id;

  p.walkPhase+=1;
}

function residentAI() {
  if(paused) return;

  const people=objects.filter(o=>o.type==="person");
  if(!people.length) return;

  simulationTick++;

  for(const p of people){
    p.moveTimer=(p.moveTimer||0)+1;

    // W nocy mieszkańcy nie spacerują bez końca
    if(clock>=22||clock<5){
      p.status="Śpi";
      p.path=[];
      continue;
    }

    if(p.path&&p.path.length){
      moveResident(p);
      continue;
    }

    // Losowy moment podjęcia kolejnej czynności
    if(p.moveTimer<2+Math.floor(Math.random()*3)) continue;

    p.moveTimer=0;

    const dest=chooseResidentDestination(p);
    if(!dest) continue;

    const path=findPath(p.x,p.y,dest.x,dest.y,p.id);
    if(path.length){
      p.path=path;
      if(p.status==="Spaceruje") p.status="Idzie";
    }else{
      p.status="Odpoczywa";
    }
  }

  render();

  if(selected){
    const selectedObject=getObjectAt(selected.x,selected.y);
    if(selectedObject?.type==="person") updateSelected();
  }
}

/* ======================== SIMULATION ======================== */

function advanceDay() {
  if(paused) return;

  day++;
  const people=objects.filter(o=>o.type==="person");

  coins+=people.length*5;
  wood+=Math.max(0,objects.filter(o=>o.type==="tree").length);

  const seasons=["Wiosna","Lato","Jesień","Zima"];
  season=seasons[Math.floor((day-1)/7)%4];

  const ws=["Słonecznie","Pochmurno","Deszczowo","Wietrznie"];
  weather=ws[Math.floor(Math.random()*ws.length)];

  if(people.length){
    happiness=Math.max(0,Math.min(100,happiness+(Math.random()*2-.8)));
    people.forEach(p=>{
      p.happiness=Math.max(0,Math.min(100,p.happiness+(Math.random()*2-.8)));
    });
  }

  updateStats();
  render();
}

function advanceClock() {
  if(paused) return;

  clock+=1;
  if(clock>=24){
    clock=0;
    advanceDay();
  }

  updateStats();
  render();
}

/* ======================== STATS ======================== */

function updateStats() {
  const count=t=>objects.filter(o=>o.type===t).length;
  const people=count("person");
  const buildings=count("house")+count("farm");
  const trees=count("tree");
  const animals=count("cow");
  const water=map.flat().filter(t=>t.terrain==="water").length;

  $("coins").textContent=coins.toLocaleString("pl-PL");
  $("wood").textContent=wood;
  $("gems").textContent=gems;
  $("population").textContent=people;

  $("statPeople").textContent=people;
  $("statBuildings").textContent=buildings;
  $("statTrees").textContent=trees;
  $("statAnimals").textContent=animals;
  $("statWater").textContent=water;

  $("dayCount").textContent=`Dzień ${day}`;
  $("worldDay").textContent=`Dzień ${day}`;
  $("season").textContent=season;
  $("weatherInfo").textContent=weather;
  $("weather").textContent=weather;

  $("happiness").textContent=Math.round(happiness)+"%";
  $("production").textContent=`+${count("farm")*20}/d`;
  $("income").textContent=people*5;

  $("worldName").textContent=worldName;
  $("worldNameInput").value=worldName;

  $("temperature").textContent=
    season==="Zima"?"-2°C":
    season==="Lato"?"24°C":"16°C";

  $("weatherIcon").textContent=
    weather==="Deszczowo"?"🌧️":
    weather==="Pochmurno"?"☁️":
    weather==="Śnieg"?"❄️":"☀️";

  const hh=String(clock).padStart(2,"0");
  $("worldDay").textContent=`${hh}:00 · Dzień ${day}`;
}

/* ======================== TUTORIAL ======================== */

function drawGuideAvatar() {
  const a=$("guideAvatar").getContext("2d");
  a.clearRect(0,0,128,160);

  const px=(x,y,w,h,c)=>{
    a.fillStyle=c;
    a.fillRect(x,y,w,h);
  };

  px(24,145,80,7,"#111b31");
  px(30,133,27,13,"#e5e5e5");
  px(72,133,27,13,"#e5e5e5");
  px(27,143,33,5,"#30313b");
  px(69,143,33,5,"#30313b");

  px(35,91,24,47,"#202632");
  px(69,91,24,47,"#202632");
  px(23,58,12,38,"#e7a47e");
  px(94,58,12,38,"#e7a47e");

  px(32,54,65,53,"#4b4d59");
  px(40,58,49,48,"#373a47");
  px(53,44,24,16,"#edb28c");

  px(38,17,54,42,"#f0b994");
  px(29,32,10,12,"#e5a984");
  px(91,32,10,12,"#e5a984");

  px(34,13,61,13,"#513323");
  px(29,18,68,11,"#593a28");
  px(33,8,17,10,"#593a28");
  px(51,4,17,12,"#67432d");
  px(67,8,20,10,"#523322");
  px(81,13,14,10,"#4a3024");

  px(45,34,7,5,"#44312b");
  px(75,34,7,5,"#44312b");
  px(47,35,3,3,"#eaf2f8");
  px(77,35,3,3,"#eaf2f8");

  px(61,37,5,8,"#d18c6b");
  px(55,49,18,3,"#a85c5b");
}

function showTutorialStep() {
  $("tutorialTitle").textContent=tutorialSteps[tutorialStep][0];
  $("tutorialMessage").textContent=tutorialSteps[tutorialStep][1];
  $("tutorialProgress").textContent=`Krok ${tutorialStep+1} z ${tutorialSteps.length}`;
  $("tutorialNext").textContent=
    tutorialStep===tutorialSteps.length-1?"Zaczynamy! 🚀":"Dalej ➜";
}

function startTutorial() {
  tutorialStep=0;
  showTutorialStep();
  $("tutorialOverlay").classList.remove("hidden");
  drawGuideAvatar();
}

function closeTutorial() {
  $("tutorialOverlay").classList.add("hidden");
}

function nextTutorial() {
  if(tutorialStep<tutorialSteps.length-1){
    tutorialStep++;
    showTutorialStep();
  }else{
    closeTutorial();
    notify("Miłej zabawy w Pixel World!");
  }
}

/* ======================== UI ======================== */

function notify(s) {
  const el=$("notification");
  el.textContent=s;
  el.classList.add("show");
  clearTimeout(notificationTimer);
  notificationTimer=setTimeout(()=>el.classList.remove("show"),2300);
}

function checkAchievement() {
  if(!hasShownAchievement&&objects.filter(o=>o.type==="person").length>=3){
    hasShownAchievement=true;
    $("achievementText").textContent="Mała społeczność";
    $("achievementToast").classList.add("achievement-pop");
    notify("🏆 Osiągnięcie: Mała społeczność!");
  }
}

function setTool(t) {
  currentTool=t;
  document.querySelectorAll(".tool,.quick-tool").forEach(b=>{
    b.classList.toggle("active",b.dataset.tool===t);
  });
  notify("Wybrano narzędzie: "+t);
}

function newGame(random) {
  worldName=random?"Nowa Kraina":"Mój Świat";
  camera={x:0,y:0};
  zoom=1;
  undoStack=[];
  redoStack=[];
  hasShownAchievement=false;
  paused=false;

  if(random) generateWorld();
  else createEmptyMap();

  $("startScreen").classList.add("hidden");
  $("gameScreen").classList.remove("hidden");

  requestAnimationFrame(resizeCanvas);
  updateStats();

  if($("tutorialChoice").checked) startTutorial();
}

/* ======================== EVENTS ======================== */

$("newWorldBtn").addEventListener("click",()=>newGame(true));
$("emptyWorldBtn").addEventListener("click",()=>newGame(false));

$("loadWorldBtn").addEventListener("click",()=>{
  if(loadWorld()){
    $("startScreen").classList.add("hidden");
    $("gameScreen").classList.remove("hidden");
    requestAnimationFrame(resizeCanvas);
  }
});

document.querySelectorAll(".tool,.quick-tool[data-tool]").forEach(b=>{
  b.addEventListener("click",()=>setTool(b.dataset.tool));
});

canvas.addEventListener("pointerdown",pointerDown);
canvas.addEventListener("pointermove",pointerMove);
canvas.addEventListener("pointerup",pointerUp);
canvas.addEventListener("pointercancel",pointerUp);
canvas.addEventListener("contextmenu",e=>e.preventDefault());

window.addEventListener("keydown",e=>{
  if(e.code==="Space"){
    spaceDown=true;
    e.preventDefault();
  }
  if(e.ctrlKey&&e.key.toLowerCase()==="z"){
    e.preventDefault();
    undo();
  }
  if(e.ctrlKey&&e.key.toLowerCase()==="y"){
    e.preventDefault();
    redo();
  }
});

window.addEventListener("keyup",e=>{
  if(e.code==="Space") spaceDown=false;
});

canvas.addEventListener("wheel",e=>{
  e.preventDefault();
  zoomAt(e.deltaY<0?.1:-.1);
},{passive:false});

$("zoomIn").addEventListener("click",()=>zoomAt(.15));
$("zoomOut").addEventListener("click",()=>zoomAt(-.15));

$("centerMap").addEventListener("click",()=>{
  camera={x:0,y:0};
  zoom=1;
  render();
});

$("saveBtn").addEventListener("click",saveWorld);
$("undoBtn").addEventListener("click",undo);
$("redoBtn").addEventListener("click",redo);

$("exitBtn").addEventListener("click",()=>{
  saveWorld();
  $("gameScreen").classList.add("hidden");
  $("startScreen").classList.remove("hidden");
});

$("worldNameInput").addEventListener("change",e=>{
  worldName=e.target.value.trim()||"Nowa Kraina";
  updateStats();
});

$("pauseBtn").addEventListener("click",()=>{
  paused=!paused;
  $("pauseBtn").textContent=paused?"▶ Wznów":"Ⅱ Pauza";
});

$("speedBtn").addEventListener("click",()=>{
  speed=speed===1?2:speed===2?3:1;
  $("speedBtn").textContent=`» x${speed}`;
});

$("tutorialBtn").addEventListener("click",startTutorial);
$("tutorialNext").addEventListener("click",nextTutorial);
$("tutorialSkip").addEventListener("click",closeTutorial);
$("tutorialClose").addEventListener("click",closeTutorial);

$("settingsBtn").addEventListener("click",()=>{
  $("settingsModal").classList.remove("hidden");
});

$("settingsClose").addEventListener("click",()=>{
  $("settingsModal").classList.add("hidden");
});

$("settingsDone").addEventListener("click",()=>{
  speed=Number($("simulationSpeed").value);
  worldName=$("worldNameInput").value.trim()||"Nowa Kraina";
  $("speedBtn").textContent=`» x${speed}`;
  $("settingsModal").classList.add("hidden");
  updateStats();
  notify("Ustawienia zapisane.");
});

$("missionsBtn").addEventListener("click",()=>{
  notify("Misja: rozbuduj osadę do 5 mieszkańców!");
});

$("achievementsBtn").addEventListener("click",()=>{
  notify(hasShownAchievement
    ?"🏆 Zdobyto: Mała społeczność"
    :"Zbuduj osadę i odkryj pierwsze osiągnięcie!");
});

window.addEventListener("resize",resizeCanvas);

/* ======================== MAIN LOOP ======================== */

function animate() {
  animFrame++;
  if(animFrame%3===0) render();
  requestAnimationFrame(animate);
}

// Ruch mieszkańców — niezależny od animacji grafiki
setInterval(residentAI,1200);

// Symulacja czasu świata
setInterval(()=>{
  if(paused) return;
  for(let i=0;i<speed;i++) advanceClock();
},5000);

createEmptyMap();
resizeCanvas();
drawGuideAvatar();
animate();

})();
