/* ==========================================================================
   HéliHome V6.2.1 — Maison-Simulateur
   Point d'entrée sécurisé, boucle d'animation temps réel et redimensionnement
   ========================================================================== */

(function () {
  let lastTs = performance.now();
  let uiAccum = 0;
  let chartAccum = 0;
  let started = false;

  function loop(now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;

    try {
      const s = window.state;
      if (s && typeof window.stepPhysics === 'function') {
        const shouldStep = s.playing || s.overloadSec > 0 || s.inrushSec > 0;

        if (shouldStep) {
          window.stepPhysics(dt);
          uiAccum += dt;
          chartAccum += dt;

          if (uiAccum >= 0.08) {
            uiAccum = 0;
            if (typeof window.renderHouseSvg === 'function') window.renderHouseSvg();
            if (typeof window.renderSidebar === 'function') window.renderSidebar();
            if (s.view === 'panel' && typeof window.renderDinPanel === 'function') window.renderDinPanel();
          }

          if (chartAccum >= 0.35) {
            chartAccum = 0;
            if (typeof window.compute24hSeries === 'function') window.compute24hSeries();
            if (typeof window.drawMiniChart === 'function') window.drawMiniChart();
            if (s.view === 'chart' && typeof window.drawBigChart === 'function') window.drawBigChart();
          }
        }
      }
    } catch (err) {
      console.error('Erreur boucle principale HéliHome:', err);
    }

    requestAnimationFrame(loop);
  }

  function boot() {
    if (started) return;
    started = true;

    try {
      if (typeof window.setupBigChartHover === 'function') {
        window.setupBigChartHover();
      } else {
        console.warn('HéliHome : js/charts.js introuvable (vérifiez le nom exact dans js/).');
      }
    } catch (err) {
      console.error('Erreur setupBigChartHover:', err);
    }

    try {
      if (typeof window.applyScenario === 'function') {
        window.applyScenario('init_2026');
      } else if (typeof window.syncAll === 'function') {
        window.syncAll();
      }
    } catch (err) {
      console.error('Erreur initialisation scénario:', err);
    }

    lastTs = performance.now();
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.addEventListener('resize', () => {
    if (typeof window.drawMiniChart === 'function') window.drawMiniChart();
    if (window.state && window.state.view === 'chart' && typeof window.drawBigChart === 'function') {
      window.drawBigChart();
    }
  });
})();