/* ════════════════════════════════════════
   js/utils.js  —  Utility functions
   ════════════════════════════════════════ */

const Utils = (() => {

  /* ── Number formatting ── */
  function fmtN(n) {
    n = +n || 0;
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'k';
    return Math.round(n).toString();
  }

  function fmtPct(n, decimals = 1) {
    return ((+n || 0) * 100).toFixed(decimals) + '%';
  }

  function fmtDate(d) {
    if (!(d instanceof Date) || isNaN(d)) return '';
    return d.toISOString().slice(0, 10);
  }

  function fmtDateShort(d) {
    return fmtDate(d).slice(5); // MM-DD
  }

  /* ── Date parsing — handles multiple formats ── */
  function parseDate(s) {
    if (!s) return null;
    if (s instanceof Date) return isNaN(s) ? null : s;
    s = String(s).trim();

    // ISO: "2026-03-10"
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      const d = new Date(s.slice(0, 10));
      return isNaN(d) ? null : d;
    }

    // US: "03/10/2026" or "3/10/26"
    const m1 = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
    if (m1) {
      const y = m1[3].length === 2 ? '20' + m1[3] : m1[3];
      const d = new Date(`${y}-${m1[1].padStart(2,'0')}-${m1[2].padStart(2,'0')}`);
      return isNaN(d) ? null : d;
    }

    // Natural: "Tue Mar 10 2026"
    const d = new Date(s);
    return isNaN(d) ? null : d;
  }

  /* ── Array math ── */
  function sum(arr) {
    return arr.reduce((a, b) => a + (isNaN(b) ? 0 : b), 0);
  }

  function avg(arr) {
    const filtered = arr.filter(v => !isNaN(v) && v !== null);
    return filtered.length ? sum(filtered) / filtered.length : 0;
  }

  function rolling(arr, window = 7) {
    return arr.map((_, i) => {
      const slice = arr.slice(Math.max(0, i - window + 1), i + 1);
      return avg(slice);
    });
  }

  /* ── Range check ── */
  function inRange(d, from, to) {
    if (!d || !from || !to) return false;
    return d >= from && d <= to;
  }

  /* ── String helpers ── */
  function cleanTitle(s) {
    return String(s || '')
      .replace(/[\u{1F000}-\u{1FFFF}]/gu, '')
      .replace(/[^\x00-\x7F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split('\n')[0]
      .slice(0, 100);
  }

  function normTitle(s) {
    return cleanTitle(s)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* ── DOM helpers ── */
  function el(id) { return document.getElementById(id); }

  function setProgress(pct) {
    const bar = el('progress-bar');
    if (bar) bar.style.width = pct + '%';
  }

  /* ── Animated counter ── */
  function animateCounter(domEl, target, duration = 900) {
    const start = performance.now();
    function step(now) {
      const p = Math.min((now - start) / duration, 1);
      const ease = 1 - Math.pow(1 - p, 3); // cubic ease-out
      domEl.textContent = fmtN(Math.round(target * ease));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function animateAllKPIs() {
    document.querySelectorAll('.kpi-val[data-target]').forEach(el => {
      animateCounter(el, +el.dataset.target);
    });
  }

  /* ── Heatmap colour ── */
  function heatColor(v, max) {
    if (!max) return 'rgba(255,255,255,0.03)';
    const t = v / max;
    const r = Math.round(30  + t * 69);
    const g = Math.round(64  + t * 54);
    const b = Math.round(173 + t * 66);
    return `rgba(${r},${g},${b},${0.12 + t * 0.7})`;
  }

  function heatTextColor(v, max) {
    return (v / (max || 1)) > 0.55 ? 'var(--text)' : 'var(--muted)';
  }

  /* ── Empty state HTML ── */
  function emptyState(msg, hint = 'Use the "Update files" button to upload data.') {
    return `<div class="empty-state">
      <h3>${msg}</h3>
      <p>${hint}</p>
    </div>`;
  }

  /* ── KPI HTML builder ── */
  function kpiHTML(label, value, accentClass, subText = '') {
    const isText = isNaN(+value) || value === '' || String(value).includes('%') || String(value).includes('h');
    const numericVal = isText ? 0 : +value;
    const displayVal = isText ? value : fmtN(numericVal);
    const dataAttr = isText ? '' : `data-target="${numericVal}"`;
    return `
      <div class="kpi ${accentClass}">
        <div class="kpi-lbl">${label}</div>
        <div class="kpi-val" ${dataAttr}>${displayVal}</div>
        ${subText ? `<div class="kpi-sub">${subText}</div>` : ''}
      </div>`;
  }

  /* ── Rank badge ── */
  function rankBadge(i) {
    const cls = i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : '';
    return `<div class="rank-badge ${cls}">${i + 1}</div>`;
  }

  return {
    fmtN, fmtPct, fmtDate, fmtDateShort,
    parseDate, sum, avg, rolling, inRange,
    cleanTitle, normTitle,
    el, setProgress, animateCounter, animateAllKPIs,
    heatColor, heatTextColor,
    emptyState, kpiHTML, rankBadge,
  };

})();
