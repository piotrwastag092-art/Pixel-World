
/* Pixel World — Procedural Pixel-Art Renderer v1.1 FIX
   Separate rendering layer. No external images or libraries required. */
(() => {
  'use strict';

  const BASE = {
    grass: ['#4b8f43','#5ea84b','#78b95b'],
    water: ['#1b6799','#247eae','#3799c5'],
    sand: ['#c5a45f','#d7b973','#e8d18c'],
    forest: ['#28633e','#347c46','#4b9651'],
    mountain: ['#667582','#8996a1','#b0b8bd'],
    snow: ['#bfd6df','#e3edf0','#f4f8f6'],
    road: ['#8b6845','#a47b4e','#c19b67']
  };

  const hash = (x,y,n=0) => {
    let v = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ Math.imul(n + 1442695041, 3266489917);
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967295;
  };

  const mix = (a,b,t) => a + (b-a)*t;

  // Poprawka: renderer ma własną funkcję clamp.
  // Dzięki temu renderowanie nie zatrzymuje całego game.js.
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

  function rect(ctx,x,y,w,h,color,z=1) {
    const unit = Math.max(.65,z);
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(x/unit)*unit,
      Math.round(y/unit)*unit,
      Math.max(unit,Math.round(w/unit)*unit),
      Math.max(unit,Math.round(h/unit)*unit)
    );
  }

  function poly(ctx,points,color) {
    ctx.fillStyle=color;
    ctx.beginPath();
    points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));
    ctx.closePath();
    ctx.fill();
  }

  function line(ctx,x1,y1,x2,y2,color,width=1) {
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    ctx.beginPath();
    ctx.moveTo(x1,y1);
    ctx.lineTo(x2,y2);
    ctx.stroke();
  }

  function tilePoint(x,y,state) {
    return {
      x: state.canvas.clientWidth/2 + state.camera.x + (x*state.TILE - state.mapWidth*state.TILE/2 + state.TILE/2)*state.zoom,
      y: state.canvas.clientHeight/2 + state.camera.y + (y*state.TILE - state.mapHeight*state.TILE/2 + state.TILE/2)*state.zoom
    };
  }

  function tileAt(state,x,y) {
    return x>=0 && y>=0 && x<state.mapWidth && y<state.mapHeight ? state.map[y][x] : null;
  }

  function terrainBase(type,x,y) {
    const pal=BASE[type]||BASE.grass;
    return pal[Math.floor(hash(x,y,1)*pal.length)];
  }

  function edgeWater(ctx,x,y,p,s,state) {
    const t=tileAt(state,x,y);
    if(!t) return;

    const z=state.zoom;
    const dirs=[[-1,0,'left'],[1,0,'right'],[0,-1,'top'],[0,1,'bottom']];

    for(const [dx,dy,side] of dirs) {
      const n=tileAt(state,x+dx,y+dy);
      if(!n || n.type==='water') continue;

      const c=n.type==='sand'?'#f1d99a':'#d6d28a';

      if(side==='left') rect(ctx,p.x-s/2,p.y-s/2,s*.10,s,c,z);
      if(side==='right') rect(ctx,p.x+s*.40,p.y-s/2,s*.10,s,c,z);
      if(side==='top') rect(ctx,p.x-s/2,p.y-s/2,s,s*.09,c,z);
      if(side==='bottom') rect(ctx,p.x-s/2,p.y+s*.41,s,s*.09,c,z);

      // A broken pale edge gives the water a hand-painted pixel shoreline.
      if(hash(x,y,side.length)>.35) {
        if(side==='left'||side==='right') {
          rect(ctx,p.x+(side==='left'?-s*.38:s*.30),p.y-s*.14,s*.08,s*.28,'#fff0bd88',z);
        } else {
          rect(ctx,p.x-s*.18,p.y+(side==='top'?-s*.38:s*.30),s*.36,s*.08,'#fff0bd88',z);
        }
      }
    }
  }

  function grassTexture(ctx,x,y,p,s,z) {
    for(let i=0;i<9;i++) {
      const r=hash(x,y,i+10);
      const px=p.x-s*.45+r*s*.9;
      const py=p.y-s*.43+hash(x,y,i+30)*s*.86;
      const size=(1+Math.floor(r*2))*z;
      const color=r>.72?'#a1cf65':r>.4?'#397d3e':'#c6da73';
      rect(ctx,px,py,size,size,color,z);
    }

    if(hash(x,y,88)>.78) {
      const fx=p.x+(hash(x,y,89)-.5)*s*.5;
      const fy=p.y+(hash(x,y,90)-.5)*s*.5;
      rect(ctx,fx,fy,2*z,2*z,'#f3d87b',z);
      rect(ctx,fx+2*z,fy-2*z,2*z,2*z,'#f2e6a8',z);
    }
  }

  function waterTexture(ctx,x,y,p,s,z,state) {
    const phase=state.animationFrame*.045;

    for(let i=0;i<4;i++) {
      const rx=hash(x,y,i+111);
      const ry=hash(x,y,i+151);
      const xx=p.x-s*.38+((rx*s*.76+phase*s*.16)%(s*.76));
      const yy=p.y-s*.38+ry*s*.76;
      const ww=(2+hash(x,y,i+191)*5)*z;

      rect(ctx,xx,yy,ww,Math.max(1,z),i%2?'#7bd3df88':'#9be5e866',z);
    }

    if(hash(x,y,211)>.83) {
      rect(ctx,p.x-s*.22,p.y+s*.2,6*z,z,'#c7f5e766',z);
    }
  }

  function mountainTexture(ctx,p,s,z,x,y) {
    const seed=hash(x,y,301);

    poly(ctx,[
      [p.x-s*.48,p.y+s*.30],
      [p.x-s*.23,p.y-s*.39],
      [p.x+s*.02,p.y-s*.48],
      [p.x+s*.39,p.y+s*.28]
    ],'#4d5c6b');

    poly(ctx,[
      [p.x-s*.20,p.y-s*.31],
      [p.x+s*.02,p.y-s*.48],
      [p.x+s*.18,p.y-s*.18],
      [p.x+s*.06,p.y-s*.04]
    ],'#cbd2d3');

    poly(ctx,[
      [p.x+s*.02,p.y-s*.48],
      [p.x+s*.39,p.y+s*.28],
      [p.x+s*.02,p.y+s*.08]
    ],'#71818e');

    poly(ctx,[
      [p.x-s*.23,p.y-s*.39],
      [p.x-s*.10,p.y-s*.31],
      [p.x-s*.20,p.y-s*.13],
      [p.x-s*.31,p.y-s*.04]
    ],'#eef0e9');

    rect(ctx,p.x-s*.3,p.y+s*.2,s*.55,s*.07,'#53636e',z);

    if(seed>.5) {
      rect(ctx,p.x+s*.2,p.y+s*.05,3*z,3*z,'#c2c8ca',z);
    }
  }

  function drawTerrain(ctx,x,y,t,p,s,state) {
    const z=state.zoom;
    const type=t.type||'grass';

    rect(ctx,p.x-s/2,p.y-s/2,s+z,s+z,terrainBase(type,x,y),z);

    // Soft, alternating border pixels keep every cell distinct at high zoom.
    rect(ctx,p.x-s/2,p.y-s/2,s,z,'#ffffff0b',z);
    rect(ctx,p.x-s/2,p.y+s/2-z,s,z,'#071b250d',z);

    if(type==='grass'||type==='forest') {
      grassTexture(ctx,x,y,p,s,z);
    }

    if(type==='water') {
      waterTexture(ctx,x,y,p,s,z,state);
    }

    if(type==='mountain') {
      mountainTexture(ctx,p,s,z,x,y);
    }

    if(type==='sand') {
      for(let i=0;i<9;i++) {
        const xx=p.x-s*.43+hash(x,y,i+320)*s*.86;
        const yy=p.y-s*.43+hash(x,y,i+340)*s*.86;
        rect(ctx,xx,yy,2*z,z,i%2?'#f1d69a':'#ad8e54',z);
      }

      if(hash(x,y,388)>.75) {
        rect(ctx,p.x-s*.25,p.y+s*.2,4*z,2*z,'#a8a06b',z);
      }
    }

    if(type==='snow') {
      for(let i=0;i<7;i++) {
        const xx=p.x-s*.4+hash(x,y,i+400)*s*.8;
        const yy=p.y-s*.4+hash(x,y,i+430)*s*.8;
        rect(ctx,xx,yy,2*z,2*z,i%2?'#ffffff':'#9ec3d0',z);
      }

      rect(ctx,p.x-s*.4,p.y+s*.28,s*.8,2*z,'#9ebdca',z);
    }

    if(type==='road') {
      rect(ctx,p.x-s*.46,p.y-s*.2,s*.92,s*.4,'#7c5d40',z);
      rect(ctx,p.x-s*.46,p.y-s*.14,s*.92,s*.05,'#c8a576',z);

      for(let i=-1;i<=1;i++) {
        rect(ctx,p.x+i*s*.2,p.y-s*.02,3*z,z,'#ead29a',z);
      }
    }

    if(type==='water') {
      edgeWater(ctx,x,y,p,s,state);
    }

    if(t.owner) {
      const k=state.kingdoms.find(q=>q.id===t.owner);

      if(k) {
        ctx.strokeStyle=k.color+'88';
        ctx.lineWidth=Math.max(1,z*.7);
        ctx.strokeRect(p.x-s/2+z,p.y-s/2+z,s-2*z,s-2*z);
      }
    }

    if(t.fire>0) {
      const f=clamp(t.fire/100,0,1);

      rect(ctx,p.x-s/2,p.y-s/2,s,s,`rgba(255,82,0,${f*.3})`,z);

      const pulse=state.animationFrame%12;

      rect(ctx,p.x-z,p.y-s*.2-pulse*z*.2,3*z,4*z,'#ffb32f',z);
      rect(ctx,p.x-3*z,p.y-s*.1,3*z,3*z,'#ff572b',z);
      rect(ctx,p.x+2*z,p.y-s*.08,3*z,3*z,'#ffe071',z);
    }

    if(state.showGrid) {
      ctx.strokeStyle='#06192b50';
      ctx.lineWidth=Math.max(.5,z*.04);
      ctx.strokeRect(p.x-s/2,p.y-s/2,s,s);
    }
  }

  function shadow(ctx,p,rx,ry,z) {
    ctx.fillStyle='#06152255';
    ctx.beginPath();
    ctx.ellipse(p.x,p.y+4*z,rx*z,ry*z,0,0,Math.PI*2);
    ctx.fill();
  }

  function treeSprite(ctx,e,p,s,z) {
    shadow(ctx,p,9,4,z);

    const variant=Math.floor(hash(Math.floor(e.x),Math.floor(e.y),611)*3);

    const greens=[
      ['#174f35','#267344','#3d9650','#70b65c'],
      ['#28563a','#3b8044','#559b4a','#93bf58'],
      ['#214e3c','#28745a','#3b9870','#73bd83']
    ][variant];

    rect(ctx,p.x-2*z,p.y-4*z,4*z,11*z,'#71452c',z);
    rect(ctx,p.x-3*z,p.y+4*z,6*z,3*z,'#583721',z);

    // Chunky layered canopy with darker outline pixels.
    rect(ctx,p.x-9*z,p.y-14*z,18*z,13*z,'#153f31',z);
    rect(ctx,p.x-7*z,p.y-19*z,14*z,18*z,greens[0],z);
    rect(ctx,p.x-10*z,p.y-13*z,20*z,10*z,greens[1],z);
    rect(ctx,p.x-6*z,p.y-22*z,12*z,10*z,greens[2],z);
    rect(ctx,p.x-3*z,p.y-24*z,6*z,4*z,greens[3],z);
    rect(ctx,p.x-7*z,p.y-16*z,4*z,3*z,greens[3],z);
    rect(ctx,p.x+3*z,p.y-11*z,4*z,3*z,greens[2],z);

    if(variant===1) {
      rect(ctx,p.x-9*z,p.y-20*z,3*z,3*z,'#d0b957',z);
      rect(ctx,p.x+6*z,p.y-15*z,3*z,3*z,'#d0b957',z);
    }
  }

  function houseSprite(ctx,b,p,s,z) {
    shadow(ctx,p,13,5,z);

    const roof=b.kingdom?(stateColor(b.kingdom)): '#a64c3c';

    rect(ctx,p.x-10*z,p.y-2*z,20*z,8*z,'#603e30',z);
    rect(ctx,p.x-9*z,p.y-12*z,18*z,15*z,'#d5a16c',z);
    rect(ctx,p.x-9*z,p.y-12*z,18*z,3*z,'#f0c58a',z);

    poly(ctx,[
      [p.x-12*z,p.y-11*z],
      [p.x,p.y-22*z],
      [p.x+12*z,p.y-11*z]
    ],roof);

    poly(ctx,[
      [p.x,p.y-22*z],
      [p.x+12*z,p.y-11*z],
      [p.x+8*z,p.y-9*z],
      [p.x-2*z,p.y-18*z]
    ],'#70372f');

    rect(ctx,p.x-3*z,p.y-5*z,6*z,8*z,'#684534',z);
    rect(ctx,p.x-7*z,p.y-8*z,4*z,4*z,'#ffe391',z);
    rect(ctx,p.x+4*z,p.y-8*z,4*z,4*z,'#ffe391',z);
    rect(ctx,p.x-8*z,p.y-16*z,4*z,2*z,'#e58d59',z);
    rect(ctx,p.x+2*z,p.y-18*z,3*z,2*z,'#e58d59',z);
    rect(ctx,p.x+6*z,p.y-25*z,3*z,7*z,'#855747',z);
    rect(ctx,p.x+5*z,p.y-27*z,5*z,2*z,'#c6b6a1',z);

    if(b.kingdom) {
      flag(ctx,p.x+11*z,p.y-24*z,roof,z);
    }
  }

  let activeState=null;

  function stateColor(id) {
    const k=activeState.kingdoms.find(q=>q.id===id);
    return k?k.color:'#a64c3c';
  }

  function flag(ctx,x,y,color,z) {
    rect(ctx,x,y,1*z,9*z,'#4e3b32',z);

    poly(ctx,[
      [x+z,y+z],
      [x+7*z,y+3*z],
      [x+z,y+6*z]
    ],color);

    rect(ctx,x+z,y+z,2*z,z,'#fff2bd',z);
  }

  function farmSprite(ctx,b,p,s,z) {
    shadow(ctx,p,14,5,z);

    rect(ctx,p.x-13*z,p.y-9*z,26*z,15*z,'#785634',z);
    rect(ctx,p.x-12*z,p.y-8*z,24*z,12*z,'#a17a45',z);

    for(let i=0;i<5;i++) {
      const xx=p.x-10*z+i*5*z;

      rect(ctx,xx,p.y-7*z,2*z,10*z,'#e1bd61',z);
      rect(ctx,xx+2*z,p.y-6*z,2*z,8*z,'#487c3e',z);
      rect(ctx,xx+1*z,p.y-10*z,1*z,3*z,'#95bd57',z);
    }

    rect(ctx,p.x-4*z,p.y+3*z,8*z,3*z,'#59422e',z);
  }

  function castleSprite(ctx,b,p,s,z) {
    shadow(ctx,p,17,6,z);

    rect(ctx,p.x-13*z,p.y-13*z,26*z,19*z,'#9e9caa',z);
    rect(ctx,p.x-11*z,p.y-16*z,22*z,4*z,'#bfc4cb',z);
    rect(ctx,p.x-16*z,p.y-25*z,8*z,31*z,'#777f9b',z);
    rect(ctx,p.x+8*z,p.y-25*z,8*z,31*z,'#777f9b',z);
    rect(ctx,p.x-5*z,p.y-31*z,10*z,37*z,'#8e96b0',z);

    poly(ctx,[
      [p.x-18*z,p.y-25*z],
      [p.x-12*z,p.y-34*z],
      [p.x-6*z,p.y-25*z]
    ],'#4b5376');

    poly(ctx,[
      [p.x+6*z,p.y-25*z],
      [p.x+12*z,p.y-34*z],
      [p.x+18*z,p.y-25*z]
    ],'#4b5376');

    poly(ctx,[
      [p.x-7*z,p.y-31*z],
      [p.x,p.y-42*z],
      [p.x+7*z,p.y-31*z]
    ],'#424c72');

    rect(ctx,p.x-3*z,p.y-7*z,6*z,13*z,'#514459',z);

    for(const dx of [-13,12]) {
      rect(ctx,p.x+dx*z,p.y-19*z,3*z,4*z,'#ffdf8d',z);
    }

    flag(ctx,p.x+2*z,p.y-42*z,b.kingdom?stateColor(b.kingdom):'#d95856',z);
    flag(ctx,p.x-12*z,p.y-34*z,b.kingdom?stateColor(b.kingdom):'#d95856',z);
  }

  function buildingSprite(ctx,b,p,s,z) {
    if(b.type==='farm') return farmSprite(ctx,b,p,s,z);
    if(b.type==='castle') return castleSprite(ctx,b,p,s,z);
    houseSprite(ctx,b,p,s,z);
  }

  function humanSprite(ctx,e,p,s,z,state) {
    const walk=Math.sin(state.animationFrame*.26+e.id.length)*z;

    const coat=[
      '#365da6',
      '#a74f5a',
      '#568e5b',
      '#9c6aa7',
      '#b87943'
    ][Math.floor(hash(e.x,e.y,e.id.length)*5)];

    shadow(ctx,p,5,2.4,z);

    // Head, hair, ears and tiny face
    rect(ctx,p.x-3*z,p.y-12*z+walk,6*z,6*z,'#e9b68d',z);
    rect(ctx,p.x-3*z,p.y-13*z+walk,6*z,2*z,'#563c32',z);
    rect(ctx,p.x-4*z,p.y-11*z+walk,2*z,3*z,'#563c32',z);
    rect(ctx,p.x-2*z,p.y-9*z+walk,1*z,1*z,'#42312d',z);
    rect(ctx,p.x+2*z,p.y-9*z+walk,1*z,1*z,'#42312d',z);

    // Tunic and hands
    rect(ctx,p.x-4*z,p.y-6*z+walk,8*z,8*z,coat,z);
    rect(ctx,p.x-5*z,p.y-5*z+walk,2*z,5*z,'#e7b28a',z);
    rect(ctx,p.x+3*z,p.y-5*z+walk,2*z,5*z,'#e7b28a',z);
    rect(ctx,p.x-3*z,p.y+2*z+walk,2*z,5*z,'#423d40',z);
    rect(ctx,p.x+1*z,p.y+2*z-walk,2*z,5*z,'#423d40',z);
    rect(ctx,p.x-4*z,p.y+6*z+walk,3*z,1*z,'#2c2730',z);
    rect(ctx,p.x+1*z,p.y+6*z-walk,3*z,1*z,'#2c2730',z);

    if(e.kingdom) {
      const k=state.kingdoms.find(q=>q.id===e.kingdom);

      if(k) {
        rect(ctx,p.x-3*z,p.y-17*z,6*z,2*z,k.color,z);
        rect(ctx,p.x-2*z,p.y-18*z,4*z,1*z,'#f1d77d',z);
      }
    }
  }

  function animalSprite(ctx,e,p,s,z,state) {
    shadow(ctx,p,7,3,z);

    if(e.type==='cow') {
      rect(ctx,p.x-7*z,p.y-4*z,13*z,8*z,'#eee9d9',z);
      rect(ctx,p.x+4*z,p.y-5*z,5*z,6*z,'#eee9d9',z);
      rect(ctx,p.x+6*z,p.y-2*z,4*z,3*z,'#e8b3a5',z);
      rect(ctx,p.x-5*z,p.y-3*z,4*z,3*z,'#3f4047',z);
      rect(ctx,p.x+1*z,p.y+1*z,3*z,3*z,'#4b4d55',z);
      rect(ctx,p.x-5*z,p.y+3*z,2*z,5*z,'#56453b',z);
      rect(ctx,p.x+3*z,p.y+3*z,2*z,5*z,'#56453b',z);
      rect(ctx,p.x+8*z,p.y-7*z,2*z,3*z,'#d9c8a6',z);

    } else if(e.type==='sheep') {
      rect(ctx,p.x-6*z,p.y-4*z,12*z,8*z,'#e9e9df',z);
      rect(ctx,p.x-7*z,p.y-2*z,4*z,5*z,'#f8f5e9',z);
      rect(ctx,p.x-3*z,p.y-7*z,5*z,5*z,'#f8f5e9',z);
      rect(ctx,p.x+1*z,p.y-6*z,5*z,5*z,'#f8f5e9',z);
      rect(ctx,p.x+5*z,p.y-2*z,4*z,5*z,'#cbb6a5',z);
      rect(ctx,p.x+7*z,p.y-1*z,1*z,1*z,'#332c34',z);
      rect(ctx,p.x-4*z,p.y+3*z,2*z,4*z,'#60514b',z);
      rect(ctx,p.x+3*z,p.y+3*z,2*z,4*z,'#60514b',z);

    } else if(e.type==='wolf') {
      rect(ctx,p.x-7*z,p.y-3*z,13*z,7*z,'#6d7785',z);
      rect(ctx,p.x+4*z,p.y-6*z,6*z,6*z,'#808b99',z);

      poly(ctx,[
        [p.x+5*z,p.y-6*z],
        [p.x+5*z,p.y-10*z],
        [p.x+8*z,p.y-6*z]
      ],'#65707e');

      poly(ctx,[
        [p.x+8*z,p.y-6*z],
        [p.x+11*z,p.y-10*z],
        [p.x+11*z,p.y-5*z]
      ],'#65707e');

      rect(ctx,p.x+8*z,p.y-3*z,1*z,1*z,'#f4d36a',z);
      rect(ctx,p.x-9*z,p.y-1*z,3*z,2*z,'#8f9aa4',z);
      rect(ctx,p.x-5*z,p.y+3*z,2*z,4*z,'#404a57',z);
      rect(ctx,p.x+3*z,p.y+3*z,2*z,4*z,'#404a57',z);

    } else if(e.type==='rabbit') {
      rect(ctx,p.x-4*z,p.y-2*z,8*z,6*z,'#e5d7c7',z);
      rect(ctx,p.x+2*z,p.y-5*z,5*z,5*z,'#eee4d9',z);
      rect(ctx,p.x+2*z,p.y-11*z,2*z,7*z,'#e5d7c7',z);
      rect(ctx,p.x+5*z,p.y-12*z,2*z,8*z,'#e5d7c7',z);
      rect(ctx,p.x+5*z,p.y-3*z,1*z,1*z,'#342b30',z);
      rect(ctx,p.x-5*z,p.y+1*z,3*z,3*z,'#fff',z);
    }
  }

  function drawEntity(ctx,e,p,s,state) {
    const z=state.zoom;

    if(e.type==='tree') {
      return treeSprite(ctx,e,p,s,z);
    }

    if(e.type==='human') {
      return humanSprite(ctx,e,p,s,z,state);
    }

    animalSprite(ctx,e,p,s,z,state);

    if(state.selected&&state.selected.kind==='entity'&&state.selected.id===e.id) {
      ctx.strokeStyle='#fff18a';
      ctx.lineWidth=Math.max(1,z);
      ctx.beginPath();
      ctx.ellipse(p.x,p.y+2*z,10*z,5*z,0,0,Math.PI*2);
      ctx.stroke();
    }
  }

  function drawParticles(ctx,w,h,state) {
    const f=state.animationFrame;

    if(state.weather==='Deszczowo'||state.weather==='Burza') {
      ctx.strokeStyle=state.weather==='Burza'?'#e7f5ff9c':'#d9f3ff6a';
      ctx.lineWidth=Math.max(1,state.zoom*.65);

      for(let i=0;i<100;i++) {
        const x=(i*83+f*3.2)%(w+30);
        const y=(i*47+f*6.4)%(h+30);
        line(ctx,x,y,x-3*state.zoom,y+9*state.zoom,'#d9f3ff6a',Math.max(1,state.zoom*.55));
      }

      if(state.weather==='Burza'&&f%180<4) {
        poly(ctx,[
          [w*.7,0],
          [w*.67,h*.2],
          [w*.7,h*.18],
          [w*.66,h*.4],
          [w*.76,h*.13],
          [w*.72,h*.15]
        ],'#fff4b9');
      }

    } else if(state.weather==='Śnieg') {
      for(let i=0;i<85;i++) {
        const x=(i*73+Math.sin(f/20+i)*12)%(w+10);
        const y=(i*59+f*.9)%(h+10);
        rect(ctx,x,y,Math.max(1,state.zoom),Math.max(1,state.zoom),'#ffffffbf',state.zoom);
      }

    } else if(state.weather==='Wietrznie') {
      for(let i=0;i<13;i++) {
        const x=(i*91+f*2.4)%(w+30);
        const y=(i*59+30)%h;
        line(ctx,x,y,x+12*state.zoom,y,'#e8f4d866',Math.max(1,state.zoom*.5));
      }
    }
  }

  function drawAtmosphere(ctx,w,h,state) {
    const hour=state.hour;
    let overlay=0;

    if(hour>=20||hour<5) {
      overlay=.43;
    } else if(hour>=18) {
      overlay=mix(.05,.4,(hour-18)/2);
    } else if(hour<7) {
      overlay=mix(.38,.08,(hour-5)/2);
    }

    if(overlay>0) {
      ctx.fillStyle=`rgba(8,18,53,${overlay})`;
      ctx.fillRect(0,0,w,h);

      if(hour>=20||hour<5) {
        for(let i=0;i<55;i++) {
          const x=hash(i,3,7)*w;
          const y=hash(i,8,9)*h;
          rect(ctx,x,y,Math.max(1,state.zoom*.7),Math.max(1,state.zoom*.7),'#fff7cdaa',state.zoom);
        }
      }

    } else {
      const sun=ctx.createRadialGradient(w*.78,h*.13,2,w*.78,h*.13,Math.max(80,w*.22));
      sun.addColorStop(0,'#fff0a51e');
      sun.addColorStop(1,'#fff0a500');
      ctx.fillStyle=sun;
      ctx.fillRect(0,0,w,h);
    }
  }

  function drawScene(state) {
    activeState=state;

    const {
      ctx,
      canvas,
      map,
      mapWidth,
      mapHeight,
      TILE,
      zoom,
      camera
    }=state;

    const w=canvas.clientWidth;
    const h=canvas.clientHeight;

    ctx.clearRect(0,0,w,h);
    ctx.imageSmoothingEnabled=false;

    // Softly layered sky-colored background outside the map.
    const bg=ctx.createLinearGradient(0,0,0,h);
    bg.addColorStop(0,'#263f60');
    bg.addColorStop(.55,'#1b3946');
    bg.addColorStop(1,'#0e202d');

    ctx.fillStyle=bg;
    ctx.fillRect(0,0,w,h);

    const left=clamp(
      Math.floor((mapWidth*TILE/2-(w/2-camera.x)/zoom)/TILE)-2,
      0,
      mapWidth
    );

    const right=clamp(
      Math.ceil((mapWidth*TILE/2+(w/2-camera.x)/zoom)/TILE)+2,
      0,
      mapWidth
    );

    const top=clamp(
      Math.floor((mapHeight*TILE/2-(h/2-camera.y)/zoom)/TILE)-2,
      0,
      mapHeight
    );

    const bottom=clamp(
      Math.ceil((mapHeight*TILE/2+(h/2-camera.y)/zoom)/TILE)+2,
      0,
      mapHeight
    );

    for(let y=top;y<bottom;y++) {
      for(let x=left;x<right;x++) {
        const t=map[y]?.[x];

        if(!t) continue;

        drawTerrain(
          ctx,
          x,
          y,
          t,
          tilePoint(x,y,state),
          TILE*zoom,
          state
        );
      }
    }

    // Draw buildings and creatures in a single depth-sorted list.
    const items=[];

    for(const b of state.buildings) {
      if(b.x>=left&&b.x<right&&b.y>=top&&b.y<bottom) {
        items.push({
          kind:'building',
          y:b.y,
          x:b.x,
          item:b
        });
      }
    }

    for(const e of state.entities) {
      if(e.alive&&e.x>=left&&e.x<right&&e.y>=top&&e.y<bottom) {
        items.push({
          kind:'entity',
          y:e.y,
          x:e.x,
          item:e
        });
      }
    }

    items.sort((a,b)=>a.y-b.y||a.x-b.x);

    for(const entry of items) {
      const p=tilePoint(entry.x,entry.y,state);

      if(entry.kind==='building') {
        drawBuilding(ctx,entry.item,p,TILE*zoom,zoom);
      } else {
        drawEntity(ctx,entry.item,p,TILE*zoom,state);
      }
    }

    // Selection ring for any selected entity or building, including trees and people.
    if(
      state.selected &&
      (state.selected.kind==='entity'||state.selected.kind==='building')
    ) {
      const target=state.selected.kind==='entity'
        ? state.entities.find(q=>q.id===state.selected.id)
        : state.buildings.find(q=>q.id===state.selected.id);

      if(target) {
        const p=tilePoint(target.x,target.y,state);

        ctx.strokeStyle='#fff18a';
        ctx.lineWidth=Math.max(1.3,zoom*1.5);
        ctx.beginPath();
        ctx.ellipse(p.x,p.y+4*zoom,13*zoom,7*zoom,0,0,Math.PI*2);
        ctx.stroke();

        ctx.fillStyle='#fff18a18';
        ctx.fill();
      }
    }

    // Selection overlay above world objects.
    if(
      state.selected &&
      state.selected.kind==='tile' &&
      state.selected.x>=0 &&
      state.selected.y>=0 &&
      state.selected.x<mapWidth &&
      state.selected.y<mapHeight
    ) {
      const p=tilePoint(state.selected.x,state.selected.y,state);
      const s=TILE*zoom;

      ctx.strokeStyle='#fff29a';
      ctx.lineWidth=Math.max(1.3,zoom*1.5);
      ctx.strokeRect(p.x-s/2+1,p.y-s/2+1,s-2,s-2);

      ctx.fillStyle='#fff5a414';
      ctx.fillRect(p.x-s/2,p.y-s/2,s,s);
    }

    drawAtmosphere(ctx,w,h,state);
    drawParticles(ctx,w,h,state);

    // Vignette gives the map more depth without obscuring its colors.
    const v=ctx.createRadialGradient(
      w/2,
      h/2,
      Math.min(w,h)*.25,
      w/2,
      h/2,
      Math.max(w,h)*.75
    );

    v.addColorStop(0,'#00000000');
    v.addColorStop(1,'#020a1780');

    ctx.fillStyle=v;
    ctx.fillRect(0,0,w,h);
  }

  function drawBuilding(ctx,b,p,s,z) {
    if(b.type==='farm') {
      return farmSprite(ctx,b,p,s,z);
    }

    if(b.type==='castle') {
      return castleSprite(ctx,b,p,s,z);
    }

    houseSprite(ctx,b,p,s,z);
  }

  window.PixelGraphics={
    drawScene
  };

})();
