/* ════════════════════════════════════════
   js/app.js  —  App controller
   ════════════════════════════════════════ */

const App = (() => {

  let _activeTab = 'overview';

  /* ── Boot ── */
  document.addEventListener('DOMContentLoaded', () => {
    SlidePanel.init();
    // If data/data.js is present, skip upload screen and go straight to dashboard
    Upload.autoLoad();
  });

  /* ── Tab switching ── */
  function switchTab(btn) {
    const panelName = btn.dataset.panel;
    if (!panelName) return;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    const panel = Utils.el('panel-' + panelName);
    if (panel) panel.classList.add('active');
    _activeTab = panelName;
    SlidePanel.close();   // close panel when switching tabs
  }

  /* ── Render all panels ── */
  function renderAll() {
    Utils.setProgress(20);
    _safeRender('overview',  PanelOverview.render);
    _safeRender('twitter',   PanelTwitter.render);
    _safeRender('linkedin',  PanelLinkedIn.render);
    _safeRender('youtube',   PanelYouTube.render);
    _safeRender('combined',  PanelCombined.render);
    Utils.setProgress(100);
    setTimeout(() => {
      Utils.setProgress(0);
      Utils.animateAllKPIs();
    }, 300);
  }

  function _safeRender(name, renderFn) {
    try {
      renderFn();
    } catch (err) {
      console.error(`[App] Error rendering panel "${name}":`, err);
      const el = Utils.el('panel-' + name);
      if (el) {
        el.innerHTML = Utils.emptyState(
          `Error rendering ${name} panel`,
          err.message || 'Check the console for details.'
        );
      }
    }
  }

  return { switchTab, renderAll };

})();
