/* ==========================================================================
   HéliHome V6.1 — Maison-Simulateur
   Point d'entrée, boucle d'animation temps réel et gestion du redimensionnement
   ========================================================================== */

(function () {
  let lastTs = performance.now();
  let uiAccum = 0;
  let chartAccum = 0;

  /**
   * Boucle principale exécutée via requestAnimationFrame.
   * Met à jour le moteur physique en continu et rafraîchit le DOM/Canvas
   * de manière fluide sans surcharger le processeur.
   */
  function loop(now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;

    try {
      const s = window.state;
      const shouldStep = s.playing || s.overloadSec > 0 || s.inrushSec > 0;

      if (shouldStep) {
        window.stepPhysics(dt);
        uiAccum += dt;
        chartAccum += dt;

        // Rafraîchissement visuel (~12 FPS pendant la simulation)
        if (uiAccum >= 0.08) {
          uiAccum = 0;
          window.renderHouseSvg();
          window.renderSidebar();
          if (s.view === 'panel') window.renderDinPanel();
        }

        // Recalcul & redessin des courbes toutes les 0.35 s en mode lecture
        if (chartAccum >= 0.35) {
          chartAccum = 0;
          window.compute24hSeries();
          window.drawMiniChart();
          if (s.view === 'chart') window.drawBigChart();
        }
      }
    } catch (err) {
      console.error('Erreur boucle principale HéliHome:', err);
    }

    requestAnimationFrame(loop);
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.setupBigChartHover();
    window.applyScenario('init_2026');
    lastTs = performance.now();
    requestAnimationFrame(loop);
  });

  window.addEventListener('resize', () => {
    window.drawMiniChart();
    if (window.state.view === 'chart') window.drawBigChart();
  });
})();
