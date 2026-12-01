/* =========================================================
   PIXEL WORLD 1.5 — LIVING CIVILIZATION SYSTEMS
   Citizens, jobs, growth, territory, diplomacy, battles, births
   ========================================================= */
(() => {
  'use strict';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;

  function kingdomOf(state, id) {
    return state.kingdoms.find(k => k.id === id) || null;
  }

  function peopleOf(state, kid) {
    return state.entities.filter(e => e.alive && !e.animal && !e.plant && e.kingdom === kid);
  }

  function buildingsOf(state, kid, type) {
    return state.buildings.filter(b => b.kingdom === kid && (!type || b.type === type));
  }

  function ensureKingdomData(k) {
    if (!k.relations) k.relations = {};
    if (!k.alliances) k.alliances = [];
    if (!k.wars) k.wars = [];
    if (!Number.isFinite(k.food)) k.food = 30;
    if (!Number.isFinite(k.morale)) k.morale = 75;
    if (!Number.isFinite(k.gold)) k.gold = 20;
    if (!Number.isFinite(k.population)) k.population = 0;
    if (!Number.isFinite(k.age)) k.age = 0;
    if (!k.color) k.color = '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');
  }

  function nearestBuilding(state, e, type) {
    let best = null, bestD = Infinity;
    for (const b of state.buildings) {
      if (type && b.type !== type) continue;
      if (e.kingdom && b.kingdom && b.kingdom !== e.kingdom) continue;
      const d = distance(e, b);
      if (d < bestD) {
        best = b;
        bestD = d;
      }
    }
    return best;
  }

  function nearestForestTile(state, e) {
    let best = null, bestD = Infinity;
    const radius = 16;
    for (let y = Math.max(0, e.y - radius); y <= Math.min(state.mapHeight - 1, e.y + radius); y++) {
      for (let x = Math.max(0, e.x - radius); x <= Math.min(state.mapWidth - 1, e.x + radius); x++) {
        const t = state.map[y][x];
        if (!t || !['forest', 'grass'].includes(t.type)) continue;
        if (state.entityAt(x, y) || state.buildingAt(x, y) || !state.passable(x, y)) continue;
        const d = Math.abs(x - e.x) + Math.abs(y - e.y);
        if (d < bestD) {
          best = { x, y };
          bestD = d;
        }
      }
    }
    return best;
  }

  function nextStep(state, e, target) {
    if (!target) return null;
    const dirs = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];
    const options = dirs.map(([dx, dy]) => ({
      x: e.x + dx,
      y: e.y + dy,
      score: Math.abs(target.x - (e.x + dx)) + Math.abs(target.y - (e.y + dy))
    }));
    options.sort((a, b) => a.score - b.score);
    const bestScore = options[0]?.score ?? 999;
    for (const p of options) {
      if (p.score > bestScore + 1) break;
      if (!state.passable(p.x, p.y) || state.entityAt(p.x, p.y) || state.buildingAt(p.x, p.y)) continue;
      return p;
    }
    return null;
  }

  function setGoal(state, e, target, activity) {
    if (!target) return;
    e.goalX = target.x;
    e.goalY = target.y;
    e.activity = activity;
    const next = nextStep(state, e, target);
    if (next) {
      e.x = next.x;
      e.y = next.y;
      e.px = next.x;
      e.py = next.y;
    }
  }

  function chooseCitizenRole(state, e, k) {
    const members = peopleOf(state, k.id);
    const farmers = members.filter(p => p.role === 'farmer').length;
    const guards = members.filter(p => p.role === 'guard').length;
    const gatherers = members.filter(p => p.role === 'gatherer').length;
    const builders = members.filter(p => p.role === 'builder').length;
    const farms = buildingsOf(state, k.id, 'farm').length;
    const barracks = buildingsOf(state, k.id, 'barracks').length;

    if (farms > 0 && farmers < Math.max(1, Math.ceil(members.length * 0.28))) return 'farmer';
    if (barracks > 0 && guards < Math.max(1, Math.floor(members.length * 0.18))) return 'guard';
    if (gatherers < Math.max(1, Math.ceil(members.length * 0.25))) return 'gatherer';
    if (builders < Math.max(0, Math.floor(members.length * 0.12))) return 'builder';
    return 'citizen';
  }

  function citizenStep(state, e) {
    const k = kingdomOf(state, e.kingdom);

    if (!k) {
      e.activity = 'wędruje';
      if (Math.random() < 0.12) {
        const p = state.findLand(e.x, e.y, 6);
        if (p) {
          e.goalX = p.x;
          e.goalY = p.y;
        }
      }
      return;
    }

    ensureKingdomData(k);
    if (!e.role) e.role = chooseCitizenRole(state, e, k);

    // Needs
    e.hunger = clamp((e.hunger || 0) + 0.18, 0, 100);
    e.energy = clamp((e.energy ?? 100) - 0.08, 0, 100);

    // Infection
    if (e.infected > 0) {
      e.infected--;
      if (state.tick % 4 === 0) e.health -= 0.55;
      if (state.tick % 10 === 0) {
        const nearby = state.entities.find(q =>
          q.alive && !q.animal && !q.plant &&
          q.id !== e.id &&
          q.kingdom === e.kingdom &&
          distance(e, q) <= 1 &&
          !(q.infected > 0)
        );
        if (nearby && Math.random() < 0.09) {
          nearby.infected = 130 + rand(0, 60);
        }
      }
      if (e.infected === 0) state.emit(e.name + ' wyzdrowiał(a).');
    }

    // Aging
    if (state.tick % 120 === 0) {
      e.age = (e.age || 0) + 1;
      if (e.age > (e.lifespan || 80) && Math.random() < 0.15) {
        e.health -= 15;
      }
    }

    const farm = nearestBuilding(state, e, 'farm');
    const home = nearestBuilding(state, e, 'house') || nearestBuilding(state, e, 'castle');
    const barracks = nearestBuilding(state, e, 'barracks');

    // Priority: hunger > rest > role
    if (e.hunger > 65 && farm) {
      setGoal(state, e, farm, 'szuka jedzenia');
      if (distance(e, farm) <= 1) {
        e.hunger = Math.max(0, e.hunger - 35);
        k.food = Math.max(0, k.food - 1);
      }
    } else if (e.energy < 20 && home) {
      setGoal(state, e, home, 'odpoczywa');
      if (distance(e, home) <= 1) e.energy = Math.min(100, e.energy + 25);
    } else if (e.role === 'farmer' && farm) {
      setGoal(state, e, farm, 'pracuje na farmie');
      if (distance(e, farm) <= 1 && state.tick % 8 === 0) {
        k.food += 1.2;
      }
    } else if (e.role === 'gatherer') {
      const forest = nearestForestTile(state, e);
      if (forest) {
        setGoal(state, e, forest, 'zbiera drewno');
        if (distance(e, forest) <= 1 && state.tick % 10 === 0) {
          state.wood = (state.wood || 0) + 1;
          k.gold = (k.gold || 0) + 0.3;
        }
      } else if (home) {
        setGoal(state, e, home, 'wraca do osady');
      }
    } else if (e.role === 'guard') {
      if (barracks) setGoal(state, e, barracks, 'patroluje');
      else if (home) setGoal(state, e, home, 'chroni osadę');
    } else if (e.role === 'builder' && home) {
      setGoal(state, e, home, 'buduje');
    } else {
      // Idle wander near home
      if (Math.random() < 0.08) {
        const p = state.findLand(e.homeX || e.x, e.homeY || e.y, 5);
        if (p) setGoal(state, e, p, 'spaceruje');
      }
    }

    // Death check
    if (e.health <= 0) {
      state.killEntity(e);
      state.emit('💀 ' + e.name + ' zginął(ęła).');
    }
  }

  function animalStep(state, e) {
    if (e.plant) return;

    // Simple animal AI
    if (e.type === 'wolf') {
      // Hunt nearby prey
      const prey = state.entities.find(q =>
        q.alive && (q.type === 'rabbit' || q.type === 'sheep' || q.type === 'cow') &&
        distance(e, q) <= 8
      );
      if (prey) {
        setGoal(state, e, prey, 'poluje');
        if (distance(e, prey) <= 1) {
          prey.health -= e.damage || 8;
          if (prey.health <= 0) {
            state.killEntity(prey);
            e.energy = Math.min(100, e.energy + 30);
            state.emit('🐺 Wilk upolował ' + prey.type);
          }
        }
      } else if (Math.random() < 0.1) {
        const p = state.findLand(e.x, e.y, 7);
        if (p) setGoal(state, e, p, 'wędruje');
      }
    } else if (e.type === 'dragon') {
      if (Math.random() < 0.04) {
        const p = state.findLand(e.x, e.y, 12);
        if (p) setGoal(state, e, p, 'lata');
      }
      // Occasional fire breath
      if (Math.random() < 0.008) {
        window.PixelDisasters?.applyFire(state, e.x, e.y, 1);
      }
    } else {
      // Herbivores wander
      if (Math.random() < 0.09) {
        const p = state.findLand(e.x, e.y, 6);
        if (p) setGoal(state, e, p, 'pasie się');
      }
    }

    if (e.health <= 0) state.killEntity(e);
  }

  function updateTerritory(state, k) {
    // Simple territory: mark tiles near buildings
    const owned = buildingsOf(state, k.id);
    for (const b of owned) {
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const tx = b.x + dx, ty = b.y + dy;
          if (state.inside(tx, ty)) {
            const t = state.map[ty][tx];
            if (t && !t.owner) t.owner = k.id;
          }
        }
      }
    }
  }

  function expandKingdom(state, k) {
    const people = peopleOf(state, k.id);
    if (people.length < 6) return;

    const houses = buildingsOf(state, k.id, 'house').length;
    const capacity = houses * 4 + 6;

    if (people.length >= capacity * 0.85 && state.wood >= 15) {
      // Try to build new house
      const leader = people[0];
      const p = state.findLand(leader.x, leader.y, 8);
      if (p && !state.buildingAt(p.x, p.y)) {
        state.addBuilding('house', p.x, p.y, k.id);
        state.wood -= 15;
        state.emit('🏠 ' + k.name + ' wybudowało nowy dom!');
      }
    }
  }

  function diplomacyStep(state) {
    if (state.kingdoms.length < 2) return;

    for (let i = 0; i < state.kingdoms.length; i++) {
      for (let j = i + 1; j < state.kingdoms.length; j++) {
        const a = state.kingdoms[i];
        const b = state.kingdoms[j];
        ensureKingdomData(a);
        ensureKingdomData(b);

        const key = [a.id, b.id].sort().join('|');
        if (!a.relations[b.id]) a.relations[b.id] = 0;
        if (!b.relations[a.id]) b.relations[a.id] = 0;

        // Random relation drift
        const drift = (Math.random() - 0.48) * 4;
        a.relations[b.id] = clamp(a.relations[b.id] + drift, -100, 100);
        b.relations[a.id] = clamp(b.relations[a.id] + drift, -100, 100);

        // Declare war
        if (a.relations[b.id] < -55 && !a.wars.includes(b.id) && Math.random() < 0.08) {
          a.wars.push(b.id);
          b.wars.push(a.id);
          if (!state.world.wars) state.world.wars = [];
          state.world.wars.push({ a: a.id, b: b.id, active: true, since: state.tick });
          state.emit('⚔️ ' + a.name + ' wypowiedziało wojnę ' + b.name + '!');
        }

        // Peace
        if (a.wars.includes(b.id) && a.relations[b.id] > -15 && Math.random() < 0.06) {
          a.wars = a.wars.filter(id => id !== b.id);
          b.wars = b.wars.filter(id => id !== a.id);
          if (state.world.wars) {
            state.world.wars.forEach(w => {
              if ((w.a === a.id && w.b === b.id) || (w.a === b.id && w.b === a.id)) w.active = false;
            });
          }
          state.emit('🕊️ ' + a.name + ' i ' + b.name + ' zawarły pokój.');
        }
      }
    }
  }

  function battleStep(state) {
    const wars = (state.world?.wars || []).filter(w => w.active);

    for (const war of wars) {
      const A = peopleOf(state, war.a);
      const B = peopleOf(state, war.b);

      for (const a of A) {
        if (a.role !== 'guard' && Math.random() > 0.4) continue;

        const b = B.slice().sort((x, y) => distance(a, x) - distance(a, y))[0];
        if (!b || distance(a, b) > 3) continue;
        if (state.tick % 4 !== 0) continue;

        a.activity = 'walczy';
        b.activity = 'walczy';
        a.role = 'guard';
        b.role = 'guard';

        const dmgA = (a.damage || 6) * (0.8 + Math.random() * 0.5);
        const dmgB = (b.damage || 6) * (0.8 + Math.random() * 0.5);

        b.health -= dmgA;
        a.health -= dmgB;
        a.lastCombat = state.tick;
        b.lastCombat = state.tick;

        if (b.health <= 0) {
          state.killEntity(b);
          state.emit('⚔️ ' + b.name + ' poległ w bitwie.');
        }
        if (a.health <= 0) {
          state.killEntity(a);
          state.emit('⚔️ ' + a.name + ' poległ w bitwie.');
        }
      }
    }
  }

  function step(state) {
    if (!state.world) state.world = {};

    for (const k of state.kingdoms) ensureKingdomData(k);

    for (const e of state.entities) {
      if (!e.alive) continue;
      if (e.animal || e.plant) {
        if (state.tick % 2 === 0) animalStep(state, e);
      } else {
        citizenStep(state, e);
      }
    }

    battleStep(state);

    if (state.tick % 30 === 0) {
      for (const k of state.kingdoms) updateTerritory(state, k);
    }

    if (state.tick % 50 === 0) {
      for (const k of state.kingdoms) expandKingdom(state, k);
    }

    if (state.tick % 70 === 0) diplomacyStep(state);
  }

  function daily(state) {
    for (const k of state.kingdoms) {
      ensureKingdomData(k);
      const people = peopleOf(state, k.id);
      k.population = people.length;
      k.age = (k.age || 0) + 1;

      // Food consumption
      const foodNeed = people.reduce((s, p) => s + (p.foodUse || 1), 0) * 0.6;
      k.food -= foodNeed;

      if (k.food < 0) {
        k.morale = clamp(k.morale - 4, 0, 100);
        for (const e of people) e.health -= 1.5;
        k.food = 0;
      } else {
        k.morale = clamp(k.morale + 1.2, 0, 100);
      }

      // Leader succession
      if (k.king && !people.some(e => e.id === k.king)) {
        k.king = people[0]?.id || null;
        if (k.king) state.emit('👑 ' + k.name + ' wybrało nowego przywódcę.');
      }

      // Births
      const adults = people.filter(e => (e.age || 0) >= 16 && e.hunger < 55 && e.health > 60);
      const capacity = buildingsOf(state, k.id, 'house').length * 4 + buildingsOf(state, k.id, 'castle').length * 6 + 4;

      if (adults.length >= 2 && people.length < capacity && Math.random() < 0.18) {
        const parent = adults[Math.floor(Math.random() * adults.length)];
        const effects = window.PixelCreatures?.getTraitEffects(parent) || {};
        const birthChance = 0.18 * (effects.birthChance || 1);

        if (Math.random() < birthChance) {
          const p = state.findLand(parent.x, parent.y, 3);
          if (p) {
            const childTraits = parent.traits && parent.traits.length && Math.random() < 0.45
              ? [parent.traits[Math.floor(Math.random() * parent.traits.length)]]
              : (Math.random() < 0.2 ? window.PixelCreatures.randomTraits(1) : []);

            state.addEntity(parent.type || 'human', p.x, p.y, {
              kingdom: k.id,
              age: 0,
              traits: childTraits
            });
            state.emit('👶 W królestwie ' + k.name + ' urodziło się dziecko!');
          }
        }
      }

      if (people.length > 0 && k.food < people.length * 1.5) {
        state.emit('⚠️ Królestwu ' + k.name + ' kończą się zapasy żywności!');
      }
    }
  }

  window.PixelLife = { step, daily };
})();
