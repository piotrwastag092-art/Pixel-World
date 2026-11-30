
/* =========================================================
   PIXEL WORLD — PERFORMANCE & PERMANENT DAY
   Optymalizacja animacji i stałe światło dzienne.
   ========================================================= */

(() => {
  'use strict';

  /* ---------------------------------------------------------
     1. LIMIT KLATEK DO 30 FPS
     --------------------------------------------------------- */

  const nativeRAF = window.requestAnimationFrame.bind(window);

  const TARGET_FPS = 30;
  const FRAME_INTERVAL = 1000 / TARGET_FPS;

  let lastFrameTime = 0;

  window.requestAnimationFrame = function(callback) {

    const scheduleFrame = () => {

      return nativeRAF((now) => {

        if(now - lastFrameTime < FRAME_INTERVAL) {
          scheduleFrame();
          return;
        }

        lastFrameTime = now;

        callback(now);
      });
    };

    return scheduleFrame();
  };


  /* ---------------------------------------------------------
     2. ZAWSZE DZIEŃ — GODZINA 12:00
     --------------------------------------------------------- */

  function lockDaylight() {

    if(!window.PixelGraphics ||
       !window.PixelGraphics.drawScene) {
      return;
    }

    const renderer = window.PixelGraphics.drawScene;

    if(renderer.__permanentDay) {
      return;
    }

    const optimizedRenderer = function(state) {

      // Renderer zawsze otrzymuje godzinę południową.
      state.hour = 12;

      return renderer.call(this,state);
    };

    optimizedRenderer.__permanentDay = true;

    window.PixelGraphics.drawScene = optimizedRenderer;
  }

  lockDaylight();


  /* ---------------------------------------------------------
     3. STAŁA GODZINA NA INTERFEJSIE
     --------------------------------------------------------- */

  function updateClockDisplay() {

    const clock = document.getElementById('clockLabel');
    const date = document.getElementById('dateLabel');

    if(clock && clock.textContent !== '12:00') {
      clock.textContent = '12:00';
    }

    if(date) {

      const match = date.textContent.match(/Dzień\s+(\d+)/i);

      if(match) {
        const expected = `Dzień ${match[1]} · 12:00`;

        if(date.textContent !== expected) {
          date.textContent = expected;
        }
      }
    }
  }

  setInterval(() => {
    lockDaylight();
    updateClockDisplay();
  },500);


  console.log(
    'PIXEL WORLD: optymalizacja aktywna — 30 FPS, stały dzień.'
  );

})();
