
/* Pixel World v1.2 — Living Civilization Systems
   Citizens, jobs, town growth, territory, diplomacy and battles. */
(() => {
  'use strict';

  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
  const key=(a,b)=>[a,b].sort().join('|');

  function kingdomOf(state,id) {
    return state.kingdoms.find(k=>k.id===id)||null;
  }

  function peopleOf(state,kid) {
    return state.entities.filter(e=>e.alive&&e.type==='human'&&e.kingdom===kid);
  }

  function buildingsOf(state,kid,type) {
    return state.buildings.filter(b=>b.kingdom===kid&&(!type||b.type===type));
  }

  function ensureKingdomData(k) {
    if(!k.relations) k.relations={};
    if(!k.alliances) k.alliances=[];
    if(!k.wars) k.wars=[];
    if(!Number.isFinite(k.food)) k.food=25;
    if(!Number.isFinite(k.morale)) k.morale=75;
    if(!Number.isFinite(k.population)) k.population=0;
  }

  function nearestBuilding(state,e,type) {
    let best=null,bestD=Infinity;

    for(const b of state.buildings) {
      if(b.type!==type) continue;
      if(e.kingdom&&b.kingdom&&b.kingdom!==e.kingdom) continue;

      const d=distance(e,b);

      if(d<bestD) {
        best=b;
        bestD=d;
      }
    }

    return best;
  }

  function nearestForestTile(state,e) {
    let best=null,bestD=Infinity;
    const radius=14;

    for(let y=Math.max(0,e.y-radius);y<=Math.min(state.mapHeight-1,e.y+radius);y++) {
      for(let x=Math.max(0,e.x-radius);x<=Math.min(state.mapWidth-1,e.x+radius);x++) {
        const t=state.map[y][x];

        if(!t||!['forest','grass'].includes(t.type)||state.entityAt(x,y)||state.buildingAt(x,y)||!state.passable(x,y)) continue;

        const d=Math.abs(x-e.x)+Math.abs(y-e.y);

        if(d<bestD) {
          best={x,y};
          bestD=d;
        }
      }
    }

    return best;
  }

  function nextStep(state,e,target) {
    if(!target) return null;

    const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];

    const options=dirs.map(([dx,dy])=>({
      x:e.x+dx,
      y:e.y+dy,
      score:Math.abs(target.x-(e.x+dx))+Math.abs(target.y-(e.y+dy))
    }));

    options.sort((a,b)=>a.score-b.score);
    const bestScore=options[0]?.score;

    for(const p of options) {
      if(p.score>bestScore+1) break;
      if(!state.passable(p.x,p.y)||state.entityAt(p.x,p.y)||state.buildingAt(p.x,p.y)) continue;
      return p;
    }

    return null;
  }

  function setGoal(state,e,target,activity) {
    if(!target) return;

    e.goalX=target.x;
    e.goalY=target.y;
    e.activity=activity;

    const next=nextStep(state,e,target);

    if(next) {
      e.x=next.x;
      e.y=next.y;
    }
  }

  function chooseCitizenRole(state,e,k) {
    const members=peopleOf(state,k.id);
    const farmers=members.filter(p=>p.role==='farmer').length;
    const guards=members.filter(p=>p.role==='guard').length;
    const gatherers=members.filter(p=>p.role==='gatherer').length;
    const farms=buildingsOf(state,k.id,'farm').length;

    if(farms>0&&farmers<Math.max(1,Math.ceil(members.length*.25))) return 'farmer';
    if(guards<Math.max(1,Math.floor(members.length*.15))) return 'guard';
    if(gatherers<Math.max(1,Math.ceil(members.length*.3))) return 'gatherer';

    return 'citizen';
  }

  function citizenStep(state,e) {
    const k=kingdomOf(state,e.kingdom);

    if(!k) {
      e.activity='wędruje';

      if(Math.random()<.14) {
        const p=state.findLand(e.x,e.y,5);
        if(p) {
          e.goalX=p.x;
          e.goalY=p.y;
        }
      }
    } else {
      ensureKingdomData(k);

      if(!e.role) e.role=chooseCitizenRole(state,e,k);

      // Basic needs evolve slowly enough to allow a settlement to develop.
      e.hunger=clamp((e.hunger||0)+.16,0,100);
      e.energy=clamp((e.energy??100)-.09,0,100);

      if(e.infected>0) {
        e.infected--;

        if(state.tick%5===0) e.health-=.45;

        if(state.tick%12===0) {
          const nearby=state.entities.find(q=>
            q.alive&&
            q.type==='human'&&
            q.id!==e.id&&
            q.kingdom===e.kingdom&&
            distance(e,q)<=1&&
            !(q.infected>0)
          );

          if(nearby&&Math.random()<.08) nearby.infected=120;
        }

        if(e.infected===0) state.emit('Mieszkaniec '+e.name+' wyzdrowiał.');
      }

      const farm=nearestBuilding(state,e,'farm');
      const home=nearestBuilding(state,e,'house')||nearestBuilding(state,e,'castle');

      if(e.hunger>60&&farm) {
        setGoal(state,e,farm,'szuka jedzenia');
      } else if(e.energy<22&&home) {
        setGoal(state,e,home,'odpoczywa');
      } else if(e.role==='farmer'&&farm) {
        setGoal(state,e,farm,'pracuje na farmie');
      } else if(e.role==='gatherer') {
        const forest=nearestForestTile(state,e);

        if(forest) {
          setGoal(state,e,forest,'zbiera drewno');
        } else if(home) {
          setGoal(state,e,home,'wraca do osady');
        }
      } else if(e.role==='guard') {
        const castle=nearestBuilding(state,e,'castle')||home;

        if(castle&&distance(e,castle)>2) {
          setGoal(state,e,castle,'pilnuje osady');
        } else {
          e.activity='pilnuje osady';
        }
      } else if(home&&distance(e,home)>5) {
        setGoal(state,e,home,'wraca do domu');
      } else if(Math.random()<.08) {
        const p=state.findLand(e.x,e.y,4);
        if(p) setGoal(state,e,p,'spaceruje');
      }

      // Work is registered only when the citizen reaches the target area.
      const nearbyFarm=nearestBuilding(state,e,'farm');

      if(nearbyFarm&&distance(e,nearbyFarm)<=1&&e.activity==='pracuje na farmie') {
        e.workProgress=(e.workProgress||0)+1;

        if(e.workProgress>=8) {
          k.food+=2;
          e.workProgress=0;
        }
      }

      if(e.role==='gatherer'&&e.activity==='zbiera drewno') {
        const t=state.map[e.y]?.[e.x];

        if(t&&['forest','grass'].includes(t.type)) {
          e.workProgress=(e.workProgress||0)+1;

          if(e.workProgress>=14) {
            state.wood+=1;
            e.workProgress=0;
          }
        }
      }

      if(home&&distance(e,home)<=1) {
        e.energy=clamp(e.energy+.7,0,100);

        if(e.hunger>60&&k.food>0) {
          k.food=Math.max(0,k.food-.05);
          e.hunger=Math.max(0,e.hunger-.6);
        }
      }

      if(e.hunger>=100) e.health-=.6;

      if(e.health<=0) {
        state.killEntity(e);
        state.emit('Mieszkaniec '+e.name+' zmarł z wycieńczenia.');
      }
    }

    if(e.moveWait>0) e.moveWait--;
  }

  function updateTerritory(state,k) {
    const castles=buildingsOf(state,k.id,'castle');
    const centers=castles.length?castles:buildingsOf(state,k.id,'house');

    if(!centers.length) return;

    const people=peopleOf(state,k.id);
    const radius=clamp(5+Math.floor(people.length/4),5,12);
    let claimed=0;

    for(const center of centers) {
      for(let y=Math.max(0,center.y-radius);y<=Math.min(state.mapHeight-1,center.y+radius);y++) {
        for(let x=Math.max(0,center.x-radius);x<=Math.min(state.mapWidth-1,center.x+radius);x++) {
          if(Math.abs(x-center.x)+Math.abs(y-center.y)>radius) continue;

          const tile=state.map[y][x];

          if(!tile||tile.type==='water'||tile.type==='mountain') continue;

          if(!tile.owner||tile.owner===k.id) {
            tile.owner=k.id;
            claimed++;
          }
        }
      }
    }

    k.territoryCount=claimed;
  }

  function expandKingdom(state,k) {
    const people=peopleOf(state,k.id);

    if(people.length<3) return;

    const houses=buildingsOf(state,k.id,'house').length;
    const farms=buildingsOf(state,k.id,'farm').length;
    const anchors=buildingsOf(state,k.id,'castle').concat(buildingsOf(state,k.id,'house'));
    const center=anchors[0]||people[0];

    if(people.length>houses*4+1&&state.gold>=45&&state.wood>=10) {
      const p=state.findLand(center.x,center.y,8);

      if(p) {
        const b=state.addBuilding('house',p.x,p.y,k.id);

        if(b) {
          state.gold-=45;
          state.wood-=10;
          state.emit('🏠 Królestwo '+k.name+' wybudowało nowy dom.');
        }
      }
    }

    if(people.length>Math.max(4,farms*5)&&state.gold>=35&&state.wood>=8) {
      const p=state.findLand(center.x+3,center.y+2,9);

      if(p) {
        const b=state.addBuilding('farm',p.x,p.y,k.id);

        if(b) {
          state.gold-=35;
          state.wood-=8;
          state.emit('🌾 Królestwo '+k.name+' rozbudowało rolnictwo.');
        }
      }
    }
  }

  function borderPairs(state) {
    const found=new Set();

    for(let y=0;y<state.mapHeight;y++) {
      for(let x=0;x<state.mapWidth;x++) {
        const id=state.map[y][x].owner;

        if(!id) continue;

        for(const [dx,dy] of [[1,0],[0,1]]) {
          const n=state.map[y+dy]?.[x+dx];

          if(n?.owner&&n.owner!==id) found.add(key(id,n.owner));
        }
      }
    }

    return [...found].map(s=>s.split('|'));
  }

  function isAtWar(state,a,b) {
    return (state.world.wars||[]).some(w=>
      w.active&&
      ((w.a===a&&w.b===b)||(w.a===b&&w.b===a))
    );
  }

  function diplomacyStep(state) {
    if(!state.world.wars) state.world.wars=[];

    const pairs=borderPairs(state);

    for(const [aId,bId] of pairs) {
      const a=kingdomOf(state,aId);
      const b=kingdomOf(state,bId);

      if(!a||!b) continue;

      ensureKingdomData(a);
      ensureKingdomData(b);

      if(a.relations[bId]===undefined) a.relations[bId]=rand(-12,18);
      if(b.relations[aId]===undefined) b.relations[aId]=a.relations[bId];

      if(!isAtWar(state,aId,bId)) {
        const relation=a.relations[bId];

        a.relations[bId]=clamp(
          relation+(Math.random()<.58?-rand(4,9):rand(0,3)),
          -100,
          100
        );

        b.relations[aId]=a.relations[bId];

        if(a.relations[bId]<-48&&Math.random()<.22) {
          state.world.wars.push({a:aId,b:bId,days:0,active:true});
          state.emit('⚔️ Wybuchła wojna: '+a.name+' kontra '+b.name+'!');
        } else if(a.relations[bId]>75&&!a.alliances.includes(bId)) {
          a.alliances.push(bId);
          b.alliances.push(aId);
          state.emit('🤝 '+a.name+' i '+b.name+' zawarły sojusz.');
        }
      }
    }

    for(const war of state.world.wars) {
      if(!war.active) continue;

      war.days=(war.days||0)+1;

      const A=peopleOf(state,war.a);
      const B=peopleOf(state,war.b);

      if(!A.length||!B.length||war.days>12) {
        war.active=false;

        const a=kingdomOf(state,war.a);
        const b=kingdomOf(state,war.b);

        if(a&&b) {
          a.relations[b.id]=Math.max(-20,a.relations[b.id]||-20);
          b.relations[a.id]=a.relations[b.id];
          state.emit('🕊️ Wojna między '+a.name+' i '+b.name+' dobiegła końca.');
        }
      }
    }
  }

  function battleStep(state) {
    const wars=(state.world.wars||[]).filter(w=>w.active);

    for(const war of wars) {
      const A=peopleOf(state,war.a);
      const B=peopleOf(state,war.b);

      for(const a of A) {
        const b=B.slice().sort((x,y)=>distance(a,x)-distance(a,y))[0];

        if(!b||distance(a,b)>2) continue;
        if(state.tick%5!==0) continue;

        a.role='guard';
        b.role='guard';
        a.activity='walczy';
        b.activity='walczy';

        const hitA=rand(2,7);
        const hitB=rand(2,7);

        b.health-=hitA;
        a.health-=hitB;
        a.lastCombat=state.tick;
        b.lastCombat=state.tick;

        if(b.health<=0) {
          state.killEntity(b);
          state.emit('⚔️ '+b.name+' poległ w bitwie.');
        }

        if(a.health<=0) {
          state.killEntity(a);
          state.emit('⚔️ '+a.name+' poległ w bitwie.');
        }
      }
    }
  }

  function step(state) {
    if(!state.world) state.world={};

    for(const k of state.kingdoms) ensureKingdomData(k);

    for(const e of state.entities) {
      if(!e.alive||e.type!=='human') continue;
      citizenStep(state,e);
    }

    battleStep(state);

    if(state.tick%24===0) {
      for(const k of state.kingdoms) updateTerritory(state,k);
    }

    if(state.tick%60===0) {
      for(const k of state.kingdoms) expandKingdom(state,k);
    }

    if(state.tick%60===0) diplomacyStep(state);
  }

  function daily(state) {
    for(const k of state.kingdoms) {
      ensureKingdomData(k);

      const people=peopleOf(state,k.id);
      k.population=people.length;
      k.age=(k.age||0)+1;

      if(k.food<0) {
        k.morale=clamp(k.morale-3,0,100);

        for(const e of people) e.health-=1;
      } else {
        k.morale=clamp(k.morale+1,0,100);
      }

      if(k.king&&!people.some(e=>e.id===k.king)) {
        k.king=people[0]?.id||null;

        if(k.king) state.emit('👑 '+k.name+' wybrało nowego przywódcę.');
      }

      if(people.length>0&&k.food<people.length*2) {
        state.emit('⚠️ Królestwu '+k.name+' kończą się zapasy żywności!');
      }

      // Adult residents can start families when the settlement has spare housing.
      const adults=people.filter(e=>e.age>=18&&e.hunger<70&&e.health>65);
      const capacity=buildingsOf(state,k.id,'house').length*4+4;

      if(adults.length>=2&&people.length<capacity&&Math.random()<.22) {
        const parent=adults[Math.floor(Math.random()*adults.length)];
        const p=state.findLand(parent.x,parent.y,3);

        if(p) {
          state.addEntity('human',p.x,p.y,{kingdom:k.id});
          state.emit('👶 W królestwie '+k.name+' urodziło się dziecko.');
        }
      }
    }
  }

  window.PixelLife={step,daily};
})();
