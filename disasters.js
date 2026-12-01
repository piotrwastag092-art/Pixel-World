/* =========================================================
   PIXEL WORLD 1.5 — DISASTERS & GOD POWERS
   ========================================================= */
(() => {
  'use strict';

  function applyFire(state, x, y, radius = 1) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const tx = x + dx;
        const ty = y + dy;
        if (!state.inside(tx, ty)) continue;

        const tile = state.map[ty][tx];
        if (!tile) continue;

        if (['grass', 'forest', 'sand', 'road'].includes(tile.type)) {
          tile.fire = Math.max(tile.fire || 0, 40 + Math.floor(Math.random() * 30));
        }

        // Burn trees
        const ent = state.entityAt(tx, ty);
        if (ent && ent.type === 'tree') {
          ent.health -= 40;
          if (ent.health <= 0) state.killEntity(ent);
        }

        // Damage living beings
        if (ent && ent.alive && !ent.plant) {
          ent.health -= 18 + Math.random() * 12;
          if (ent.health <= 0) state.killEntity(ent);
        }
      }
    }
    state.emit('🔥 Ogień szaleje!');
  }

  function applyLightning(state, x, y) {
    const tile = state.tileAt(x, y);
    if (tile) {
      tile.fire = Math.max(tile.fire || 0, 25);
    }

    const ent = state.entityAt(x, y);
    if (ent && ent.alive) {
      ent.health -= 55 + Math.random() * 30;
      if (ent.health <= 0) {
        state.killEntity(ent);
        state.emit('⚡ Piorun poraził ' + ent.name + '!');
      } else {
        state.emit('⚡ Piorun uderzył w ' + ent.name + '!');
      }
    } else {
      state.emit('⚡ Piorun uderzył w ziemię!');
    }
  }

  function applyBomb(state, x, y, radius = 2) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const dist = Math.abs(dx) + Math.abs(dy);
        if (dist > radius) continue;

        const tx = x + dx;
        const ty = y + dy;
        if (!state.inside(tx, ty)) continue;

        const tile = state.map[ty][tx];
        if (tile && tile.type !== 'water' && tile.type !== 'mountain') {
          if (Math.random() < 0.55) tile.type = 'sand';
          tile.fire = 0;
        }

        const ent = state.entityAt(tx, ty);
        if (ent && ent.alive) {
          ent.health -= 70 - dist * 15;
          if (ent.health <= 0) state.killEntity(ent);
        }

        const b = state.buildingAt(tx, ty);
        if (b) {
          state.buildings = state.buildings.filter(bb => bb.id !== b.id);
        }
      }
    }
    state.emit('💥 Potężna eksplozja!');
  }

  function applyHeal(state, x, y, radius = 2) {
    let healed = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const ent = state.entityAt(x + dx, y + dy);
        if (ent && ent.alive && !ent.plant) {
          const before = ent.health;
          ent.health = Math.min(ent.maxHealth, ent.health + 45);
          ent.infected = 0;
          if (ent.health > before) healed++;
        }
      }
    }
    state.emit(healed ? `💚 Uleczono ${healed} istot` : '💚 Energia uzdrawiająca rozeszła się po okolicy');
  }

  function applyMeteor(state, x, y) {
    applyBomb(state, x, y, 3);
    // Extra fire ring
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > 3 && Math.abs(dx) + Math.abs(dy) <= 4) {
          const tx = x + dx, ty = y + dy;
          if (state.inside(tx, ty)) {
            const t = state.map[ty][tx];
            if (t && t.type !== 'water') t.fire = 50;
          }
        }
      }
    }
    state.emit('☄️ Meteoryt spadł z nieba!');
  }

  function applyTornado(state, x, y) {
    const radius = 4;
    for (let i = 0; i < 18; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * radius;
      const tx = Math.round(x + Math.cos(angle) * dist);
      const ty = Math.round(y + Math.sin(angle) * dist);

      if (!state.inside(tx, ty)) continue;

      const ent = state.entityAt(tx, ty);
      if (ent && ent.alive && !ent.plant) {
        // Throw the entity
        const nx = Math.round(tx + (Math.random() - 0.5) * 8);
        const ny = Math.round(ty + (Math.random() - 0.5) * 8);
        if (state.passable(nx, ny) && !state.entityAt(nx, ny)) {
          ent.x = nx;
          ent.y = ny;
          ent.px = nx;
          ent.py = ny;
        }
        ent.health -= 12 + Math.random() * 15;
        if (ent.health <= 0) state.killEntity(ent);
      }

      const tile = state.map[ty]?.[tx];
      if (tile && tile.type === 'forest' && Math.random() < 0.3) {
        tile.type = 'grass';
      }
    }
    state.emit('🌪️ Tornado przetoczyło się przez krainę!');
  }

  function applyPlague(state, x, y, radius = 3) {
    let infected = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const ent = state.entityAt(x + dx, y + dy);
        if (ent && ent.alive && !ent.animal && !ent.plant) {
          const resist = window.PixelCreatures?.getTraitEffects(ent)?.plagueResist || 1;
          if (Math.random() < 0.55 / resist) {
            ent.infected = 150 + Math.floor(Math.random() * 80);
            infected++;
          }
        }
      }
    }
    state.emit(infected ? `🦠 Zaraza ogarnęła ${infected} istot!` : '🦠 Zaraza nie znalazła ofiar');
  }

  function applyRain(state, x, y, radius = 4) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const tx = x + dx, ty = y + dy;
        if (!state.inside(tx, ty)) continue;
        const tile = state.map[ty][tx];
        if (tile) tile.fire = 0;
      }
    }
    state.emit('🌧️ Deszcz ugasił ogień i przyniósł ulgę');
  }

  function applyBless(state, x, y, radius = 3) {
    let count = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const ent = state.entityAt(x + dx, y + dy);
        if (ent && ent.alive && !ent.plant) {
          if (!ent.traits) ent.traits = [];
          if (!ent.traits.includes('blessed') && Math.random() < 0.45) {
            ent.traits.push('blessed');
            count++;
          }
          ent.health = Math.min(ent.maxHealth, ent.health + 25);
          ent.morale = Math.min(100, (ent.morale || 70) + 15);
        }
      }
    }
    state.emit(count ? `✨ Błogosławieństwo spłynęło na ${count} istot` : '✨ Boska energia rozeszła się po okolicy');
  }

  function usePower(state, tool, x, y) {
    switch (tool) {
      case 'fire':      applyFire(state, x, y, 1); break;
      case 'lightning': applyLightning(state, x, y); break;
      case 'bomb':      applyBomb(state, x, y, 2); break;
      case 'heal':      applyHeal(state, x, y, 2); break;
      case 'meteor':    applyMeteor(state, x, y); break;
      case 'tornado':   applyTornado(state, x, y); break;
      case 'plague':    applyPlague(state, x, y, 3); break;
      case 'rain':      applyRain(state, x, y, 4); break;
      case 'bless':     applyBless(state, x, y, 3); break;
      default: return false;
    }
    return true;
  }

  window.PixelDisasters = {
    usePower,
    applyFire,
    applyLightning,
    applyBomb,
    applyHeal,
    applyMeteor,
    applyTornado,
    applyPlague,
    applyRain,
    applyBless
  };
})();
