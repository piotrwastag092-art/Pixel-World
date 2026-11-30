
/* Pixel World v1.2 — territory borders, kingdom banners and citizen indicators. */
(() => {
  'use strict';

  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

  function toScreen(x,y,s) {
    return {
      x:s.canvas.clientWidth/2+s.camera.x+(x*s.TILE-s.mapWidth*s.TILE/2+s.TILE/2)*s.zoom,
      y:s.canvas.clientHeight/2+s.camera.y+(y*s.TILE-s.mapHeight*s.TILE/2+s.TILE/2)*s.zoom
    };
  }

  function drawTerritories(ctx,s) {
    const z=s.zoom;

    if(z<.48) return;

    const step=s.TILE*z;

    ctx.save();

    for(let y=0;y<s.mapHeight;y++) {
      for(let x=0;x<s.mapWidth;x++) {
        const t=s.map[y][x];

        if(!t.owner) continue;

        const k=s.kingdoms.find(q=>q.id===t.owner);

        if(!k) continue;

        const p=toScreen(x,y,s);

        ctx.strokeStyle=k.color+'cc';
        ctx.lineWidth=Math.max(1,z*.8);

        const n=s.map[y-1]?.[x];
        const e=s.map[y]?.[x+1];
        const so=s.map[y+1]?.[x];
        const w=s.map[y]?.[x-1];

        if(!n||n.owner!==t.owner) {
          ctx.beginPath();
          ctx.moveTo(p.x-step/2,p.y-step/2);
          ctx.lineTo(p.x+step/2,p.y-step/2);
          ctx.stroke();
        }

        if(!e||e.owner!==t.owner) {
          ctx.beginPath();
          ctx.moveTo(p.x+step/2,p.y-step/2);
          ctx.lineTo(p.x+step/2,p.y+step/2);
          ctx.stroke();
        }

        if(!so||so.owner!==t.owner) {
          ctx.beginPath();
          ctx.moveTo(p.x-step/2,p.y+step/2);
          ctx.lineTo(p.x+step/2,p.y+step/2);
          ctx.stroke();
        }

        if(!w||w.owner!==t.owner) {
          ctx.beginPath();
          ctx.moveTo(p.x-step/2,p.y-step/2);
          ctx.lineTo(p.x-step/2,p.y+step/2);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  function drawKingdomNames(ctx,s) {
    if(s.zoom<.7) return;

    ctx.save();
    ctx.textAlign='center';
    ctx.textBaseline='middle';

    for(const k of s.kingdoms) {
      const castle=s.buildings.find(b=>b.type==='castle'&&b.kingdom===k.id);
      const fallback=s.entities.find(e=>e.type==='human'&&e.kingdom===k.id);
      const anchor=castle||fallback;

      if(!anchor) continue;

      const p=toScreen(anchor.x,anchor.y,s);
      const label=k.name||'Królestwo';

      ctx.font=`bold ${clamp(10*s.zoom,9,15)}px Nunito, sans-serif`;

      const width=ctx.measureText(label).width+18;
      const height=20*s.zoom;

      ctx.fillStyle='#06152be8';
      ctx.strokeStyle=k.color;
      ctx.lineWidth=Math.max(1,s.zoom);

      ctx.beginPath();
      ctx.roundRect(p.x-width/2,p.y-52*s.zoom,width,height,5*s.zoom);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle='#fff';
      ctx.fillText(label,p.x,p.y-42*s.zoom);

      ctx.fillStyle=k.color;
      ctx.fillRect(p.x-width/2+4,p.y-52*s.zoom+4,3*s.zoom,12*s.zoom);
    }

    ctx.restore();
  }

  function drawCitizenBadges(ctx,s) {
    if(s.zoom<1.05) return;

    ctx.save();

    for(const e of s.entities) {
      if(!e.alive||e.type!=='human'||!e.activity) continue;

      if(e.activity==='wędruje'||e.activity==='spaceruje') continue;

      const p=toScreen(e.x,e.y,s);

      const color=e.activity==='walczy'
        ?'#ff5a68'
        :e.activity.includes('farmie')
          ?'#8be66e'
          :e.activity.includes('drewno')
            ?'#d6b073'
            :e.activity.includes('odpoczywa')
              ?'#88cfff'
              :'#ffe18a';

      ctx.fillStyle='#071326dc';
      ctx.fillRect(p.x-5*s.zoom,p.y-23*s.zoom,10*s.zoom,2*s.zoom);

      ctx.fillStyle=color;
      ctx.fillRect(p.x-5*s.zoom,p.y-23*s.zoom,10*s.zoom,2*s.zoom);

      if(e.health<70) {
        ctx.fillStyle='#45232b';
        ctx.fillRect(p.x-5*s.zoom,p.y-26*s.zoom,10*s.zoom,2*s.zoom);

        ctx.fillStyle='#ff5a64';
        ctx.fillRect(
          p.x-5*s.zoom,
          p.y-26*s.zoom,
          10*s.zoom*clamp(e.health/100,0,1),
          2*s.zoom
        );
      }
    }

    ctx.restore();
  }

  function draw(state) {
    if(!state||!state.ctx||!state.map) return;

    const ctx=state.ctx;

    drawTerritories(ctx,state);
    drawKingdomNames(ctx,state);
    drawCitizenBadges(ctx,state);
  }

  window.PixelWorldOverlay={draw};
})();
