/* ════════════════════════════════════════
   js/charts.js  —  Chart factory
   Wraps Chart.js with consistent theming.
   ════════════════════════════════════════ */

const Charts = (() => {

  const _registry = {};

  /* ── Shared defaults ── */
  const DEFAULTS = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 700, easing: 'easeInOutQuart' },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#1a1e28',
        borderColor: 'rgba(255,255,255,0.1)',
        borderWidth: 1,
        titleColor: '#e2e8f0',
        bodyColor: '#64748b',
        padding: 10,
        cornerRadius: 8,
      },
    },
    scales: {
      x: {
        ticks: { color: '#64748b', font: { size: 10 }, maxTicksLimit: 10, autoSkip: true },
        grid:  { color: 'rgba(255,255,255,0.04)' },
        border:{ color: 'rgba(255,255,255,0.07)' },
      },
      y: {
        ticks: { color: '#64748b', font: { size: 10 } },
        grid:  { color: 'rgba(255,255,255,0.04)' },
        border:{ color: 'rgba(255,255,255,0.07)' },
      },
    },
  };

  /* ── Dataset helpers ── */
  function line(data, color, opts = {}) {
    const rgba = color.startsWith('#')
      ? _hexToRgba(color, 0.08)
      : color.replace('rgb(', 'rgba(').replace(')', ',0.08)');
    return {
      data,
      borderColor: color,
      backgroundColor: rgba,
      borderWidth: 2,
      pointRadius: 0,
      tension: 0.4,
      fill: true,
      ...opts,
    };
  }

  function bar(data, color, opts = {}) {
    const rgba = color.startsWith('#')
      ? _hexToRgba(color, 0.72)
      : color.replace('rgb(', 'rgba(').replace(')', ',0.72)');
    return {
      data,
      backgroundColor: rgba,
      borderRadius: 3,
      ...opts,
    };
  }

  /* ── Chart creator ── */
  function make(canvasId, config) {
    // Destroy previous instance if exists
    if (_registry[canvasId]) {
      _registry[canvasId].destroy();
      delete _registry[canvasId];
    }
    const canvas = Utils.el(canvasId);
    if (!canvas) return null;
    _registry[canvasId] = new Chart(canvas, config);
    return _registry[canvasId];
  }

  /* ── Preset configs ── */

  function lineChart(canvasId, labels, datasets, extraOpts = {}) {
    return make(canvasId, {
      type: 'line',
      data: { labels, datasets },
      options: _merge(DEFAULTS, extraOpts),
    });
  }

  function barChart(canvasId, labels, datasets, extraOpts = {}) {
    return make(canvasId, {
      type: 'bar',
      data: { labels, datasets },
      options: _merge(DEFAULTS, extraOpts),
    });
  }

  function dualAxis(canvasId, labels, datasets, extraOpts = {}) {
    const opts = _merge(DEFAULTS, {
      scales: {
        x: DEFAULTS.scales.x,
        y:  { ...DEFAULTS.scales.y, position: 'left' },
        y1: { ...DEFAULTS.scales.y, position: 'right', grid: { display: false } },
      },
      ...extraOpts,
    });
    return make(canvasId, {
      type: 'bar',
      data: { labels, datasets },
      options: opts,
    });
  }

  function donut(canvasId, labels, data, colors, labelsElId) {
    make(canvasId, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors,
          borderWidth: 0,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        cutout: '70%',
        animation: { duration: 700, easing: 'easeInOutQuart' },
        plugins: {
          legend: { display: false },
          tooltip: DEFAULTS.plugins.tooltip,
        },
      },
    });

    // Render legend separately
    if (labelsElId) {
      const el = Utils.el(labelsElId);
      if (el) {
        el.innerHTML = labels.map((lbl, i) =>
          `<div class="dl-row">
            <span class="dl-dot" style="background:${colors[i]}"></span>
            <span class="dl-name">${lbl}</span>
            <span class="dl-val">${Utils.fmtN(data[i])}</span>
          </div>`
        ).join('');
      }
    }
  }

  function scatter(canvasId, datasets, extraOpts = {}) {
    const opts = _merge(DEFAULTS, extraOpts);
    return make(canvasId, {
      type: 'scatter',
      data: { datasets },
      options: opts,
    });
  }

  function horizontalBar(canvasId, labels, datasets, extraOpts = {}) {
    const opts = _merge(DEFAULTS, { indexAxis: 'y', ...extraOpts });
    return make(canvasId, {
      type: 'bar',
      data: { labels, datasets },
      options: opts,
    });
  }

  /* ── DOW Heatmap renderer (pure DOM, no canvas) ── */
  function dowHeatmap(containerId, rows, getDate, getValue) {
    const el = Utils.el(containerId);
    if (!el) return;

    const days  = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    const sums  = new Array(7).fill(0);
    const counts = new Array(7).fill(0);

    rows.forEach(r => {
      const d = getDate(r);
      if (!d) return;
      const dow = (d.getDay() + 6) % 7; // Mon=0
      sums[dow]  += getValue(r) || 0;
      counts[dow]++;
    });

    const avgs = sums.map((s, i) => counts[i] ? s / counts[i] : 0);
    const mx   = Math.max(...avgs, 1);

    el.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:5px;margin-top:8px;">
        ${days.map(d => `<div style="text-align:center;font-size:10px;color:var(--muted);padding-bottom:3px">${d}</div>`).join('')}
        ${avgs.map((v, i) => `
          <div class="hm-cell"
               style="background:${Utils.heatColor(v, mx)};color:${Utils.heatTextColor(v, mx)}"
               title="${days[i]}: ${Math.round(v)}">
            ${Math.round(v)}
          </div>`
        ).join('')}
      </div>`;
  }

  /* ── Cross-platform double-row heatmap ── */
  function crossPlatformHeatmap(containerId, twRows, liRows) {
    const el = Utils.el(containerId);
    if (!el) return;

    const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

    function calcAvgs(rows, getValue) {
      const s = new Array(7).fill(0), c = new Array(7).fill(0);
      rows.forEach(r => {
        const d = r._date; if (!d) return;
        const dow = (d.getDay() + 6) % 7;
        s[dow] += getValue(r) || 0;
        c[dow]++;
      });
      return s.map((v, i) => c[i] ? v / c[i] : 0);
    }

    const twAvgs = calcAvgs(twRows, r => +r.Impressions || 0);
    const liAvgs = calcAvgs(liRows, r => {
      const engKey = Object.keys(r).find(k => k.toLowerCase().includes('engagement') && k.toLowerCase().includes('total')) || '';
      return (+r[engKey] || 0) * 100;
    });

    const twMax = Math.max(...twAvgs, 1);
    const liMax = Math.max(...liAvgs, 1);

    const rowLabel = (label) =>
      `<div class="hm-row-label" style="font-size:11px;color:var(--muted);padding-right:4px">${label}</div>`;

    el.innerHTML = `
      <div style="display:grid;grid-template-columns:48px repeat(7,1fr);gap:5px;margin-top:8px;">
        <div></div>
        ${days.map(d => `<div style="text-align:center;font-size:10px;color:var(--muted);padding-bottom:3px">${d}</div>`).join('')}
        ${rowLabel('Twitter')}
        ${twAvgs.map((v,i) => `<div class="hm-cell" style="background:${Utils.heatColor(v,twMax)};color:${Utils.heatTextColor(v,twMax)}" title="Avg: ${Math.round(v)}">${Math.round(v)}</div>`).join('')}
        ${rowLabel('LinkedIn')}
        ${liAvgs.map((v,i) => `<div class="hm-cell" style="background:${Utils.heatColor(v,liMax)};color:${Utils.heatTextColor(v,liMax)}" title="Avg: ${Math.round(v)}%">${Math.round(v)}</div>`).join('')}
      </div>`;
  }

  /* ── Bar rows (DOM-based, animated) ── */
  function barRows(containerId, items, color) {
    const el = Utils.el(containerId);
    if (!el || !items.length) return;
    const max = Math.max(...items.map(d => d.value), 1);
    el.innerHTML = items.map(d => `
      <div class="bar-row">
        <div class="bar-label" title="${d.label}">${d.label}</div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${Math.round(d.value/max*100)}%;background:${color}"></div>
        </div>
        <div class="bar-num">${Utils.fmtN(d.value)}</div>
      </div>`
    ).join('');
  }

  /* ── Inline bar (table cell) ── */
  function inlineBar(value, max, color) {
    const w = max ? Math.round(value / max * 100) : 0;
    return `<div class="inline-bar">
      <div class="inline-bar-track">
        <div class="inline-bar-fill" style="width:${w}%;background:${color}"></div>
      </div>
      <span style="font-family:var(--mono);font-size:11px;color:var(--muted)">${Utils.fmtN(value)}</span>
    </div>`;
  }

  /* ── Helpers ── */
  function _hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1,3),16);
    const g = parseInt(hex.slice(3,5),16);
    const b = parseInt(hex.slice(5,7),16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function _merge(base, extra) {
    // Shallow recursive merge
    const out = { ...base };
    Object.keys(extra).forEach(k => {
      if (extra[k] && typeof extra[k] === 'object' && !Array.isArray(extra[k])) {
        out[k] = _merge(base[k] || {}, extra[k]);
      } else {
        out[k] = extra[k];
      }
    });
    return out;
  }

  return {
    line, bar,
    make, lineChart, barChart, dualAxis, donut, scatter, horizontalBar,
    dowHeatmap, crossPlatformHeatmap, barRows, inlineBar,
    DEFAULTS,
  };

})();
