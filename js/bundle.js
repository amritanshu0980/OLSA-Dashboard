/* ════════════════════════════════════════
   js/store.js  —  Global data store
   Single source of truth for all data.
   ════════════════════════════════════════ */

const Store = (() => {

  /* Raw parsed data from uploads */
  const _data = {
    tw:           null,   // Array of daily Twitter rows
    li_content:   null,   // { metrics: [], posts: [] }
    li_followers: null,   // Array of daily follower rows
    yt:           null,   // { daily: [], videos: [] }
  };

  /* Which platforms have data */
  function available() {
    return {
      tw:  !!_data.tw,
      li:  !!_data.li_content,
      lif: !!_data.li_followers,
      yt:  !!_data.yt,
    };
  }

  function hasAny() {
    return Object.values(_data).some(v => v !== null);
  }

  /* Setters */
  function set(key, value) {
    if (!(key in _data)) {
      console.warn(`[Store] Unknown key: ${key}`);
      return;
    }
    _data[key] = value;
  }

  /* Getters */
  function get(key) { return _data[key]; }

  function getAll() { return { ..._data }; }

  return { set, get, getAll, available, hasAny };

})();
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
/* ════════════════════════════════════════
   js/upload.js  —  File upload & parsing
   ════════════════════════════════════════ */

const Upload = (() => {

  /* ── Drag & drop handlers ── */
  function onDrag(e, cardId) {
    e.preventDefault();
    Utils.el(cardId)?.classList.add('dragging');
  }

  function offDrag(cardId) {
    Utils.el(cardId)?.classList.remove('dragging');
  }

  function onDrop(e, type) {
    e.preventDefault();
    const cardId = 'card-' + type.replace('li_content', 'li').replace('li_followers', 'lif');
    offDrag(cardId);
    const file = e.dataTransfer?.files?.[0];
    if (file) _processFile(file, type);
  }

  function handleFile(input, type) {
    const file = input?.files?.[0];
    if (file) _processFile(file, type);
  }

  /* ── Core file processor ── */
  function _processFile(file, type) {
    Utils.setProgress(20);
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const wb   = XLSX.read(data, { type: 'array', cellDates: true });
        _parseWorkbook(wb, type, file.name);
      } catch (err) {
        // Fallback: try plain CSV text
        try {
          const text = new TextDecoder().decode(new Uint8Array(e.target.result));
          _parseCSV(text, type, file.name);
        } catch (err2) {
          console.error('[Upload] Parse failed:', err2);
          alert(`Could not parse "${file.name}". Please check it is a valid CSV or Excel file.`);
        }
      }
      Utils.setProgress(100);
      setTimeout(() => Utils.setProgress(0), 600);
    };

    reader.readAsArrayBuffer(file);
  }

  /* ── Excel workbook parser ── */
  function _parseWorkbook(wb, type, filename) {
    switch (type) {
      case 'tw':           _parseTw(wb, filename);          break;
      case 'li_content':   _parseLiContent(wb, filename);   break;
      case 'li_followers': _parseLiFollowers(wb, filename);  break;
      case 'yt':           _parseYt(wb, filename);           break;
    }
  }

  /* Twitter / X — CSV with header row */
  function _parseTw(wb, filename) {
    const ws   = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { raw: false });
    const parsed = rows.map(r => ({
      ...r,
      _date: Utils.parseDate(r.Date || r.date),
    }));
    Store.set('tw', parsed);
    _markDone('tw', filename);
  }

  /* LinkedIn Content Analytics — Metrics + All Posts sheets */
  function _parseLiContent(wb, filename) {
    // ── Metrics sheet ──
    const metricSheet = wb.SheetNames.find(s =>
      s.toLowerCase().includes('metric')
    ) || wb.SheetNames[0];

    const msWs  = wb.Sheets[metricSheet];
    const msRaw = XLSX.utils.sheet_to_json(msWs, { header: 1, raw: false });

    // Locate header row (first row containing "date")
    let hdrIdx = msRaw.findIndex(r =>
      r.some(c => String(c || '').toLowerCase().trim() === 'date')
    );
    if (hdrIdx < 0) hdrIdx = 1;

    const hdrs    = msRaw[hdrIdx].map(h => String(h || '').trim());
    const metrics = msRaw.slice(hdrIdx + 1)
      .filter(r => r[0])
      .map(r => {
        const obj = {};
        hdrs.forEach((h, i) => { obj[h] = r[i]; });
        obj._date = Utils.parseDate(obj[hdrs[0]]);
        return obj;
      });

    // ── All Posts sheet ──
    let posts = [];
    const postSheet = wb.SheetNames.find(s =>
      s.toLowerCase().includes('post')
    );
    if (postSheet) {
      const psWs  = wb.Sheets[postSheet];
      const psRaw = XLSX.utils.sheet_to_json(psWs, { header: 1, raw: false });

      let phIdx = psRaw.findIndex(r =>
        r.some(c =>
          String(c || '').toLowerCase().includes('post title') ||
          String(c || '').toLowerCase().includes('impression')
        )
      );
      if (phIdx < 0) phIdx = 1;

      const phdrs = psRaw[phIdx].map(h => String(h || '').trim());
      posts = psRaw.slice(phIdx + 1)
        .filter(r => r.some(c => c))
        .map(r => {
          const o = {};
          phdrs.forEach((h, i) => { o[h] = r[i]; });
          return o;
        });
    }

    Store.set('li_content', { metrics, posts });
    _markDone('li', filename);
  }

  /* LinkedIn Follower Analytics */
  function _parseLiFollowers(wb, filename) {
    const sheet = wb.SheetNames.find(s =>
      s.toLowerCase().includes('follow')
    ) || wb.SheetNames[0];

    const ws   = wb.Sheets[sheet];
    const rows = XLSX.utils.sheet_to_json(ws, { raw: false });
    const parsed = rows.map(r => ({
      ...r,
      _date: Utils.parseDate(r.Date || r.date),
    }));
    Store.set('li_followers', parsed);
    _markDone('lif', filename);
  }

  /* YouTube — Totals (daily) + Table data (videos) sheets */
  function _parseYt(wb, filename) {
    const totSheet = wb.SheetNames.find(s =>
      s.toLowerCase().includes('total')
    ) || wb.SheetNames[0];

    const tblSheet = wb.SheetNames.find(s =>
      s.toLowerCase().includes('table')
    );

    const dailyWs = wb.Sheets[totSheet];
    const daily   = XLSX.utils.sheet_to_json(dailyWs, { raw: false }).map(r => ({
      ...r,
      _date: Utils.parseDate(r.Date || r.date),
    }));

    let videos = [];
    let totals = null;
    if (tblSheet) {
      const tblWs  = wb.Sheets[tblSheet];
      const allRows= XLSX.utils.sheet_to_json(tblWs, { raw: false });
      // Extract the Total row for accurate channel-level KPIs
      const totalRow = allRows.find(r => r.Content === 'Total');
      if (totalRow) {
        totals = {
          'Views':                              +totalRow.Views || 0,
          'Watch time (hours)':                 +totalRow['Watch time (hours)'] || 0,
          'Subscribers':                        +totalRow.Subscribers || 0,
          'Impressions':                        +totalRow.Impressions || 0,
          'Impressions click-through rate (%)': +totalRow['Impressions click-through rate (%)'] || 0,
        };
      }
      // Exclude the Total row from per-video list
      videos = allRows.filter(r => r.Content && r.Content !== 'Total');
    }

    Store.set('yt', { daily, videos, totals });
    _markDone('yt', filename);
  }

  /* CSV fallback (Twitter exports) */
  function _parseCSV(text, type, filename) {
    const lines = text.trim().split('\n');
    const hdrs  = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
    const rows  = lines.slice(1).map(line => {
      const vals = line.match(/"[^"]*"|[^,]+|(?<=,)(?=,)|^(?=,)|(?<=,)$/g) || line.split(',');
      const obj  = {};
      hdrs.forEach((h, i) => {
        obj[h] = (vals[i] || '').replace(/^"|"$/g, '').trim();
      });
      obj._date = Utils.parseDate(obj[hdrs[0]]);
      return obj;
    });

    if (type === 'tw') {
      Store.set('tw', rows);
      _markDone('tw', filename);
    }
    _checkReady();
  }

  /* ── UI helpers ── */
  function _markDone(cardSuffix, filename) {
    const fnEl   = Utils.el('fn-' + cardSuffix);
    const cardEl = Utils.el('card-' + cardSuffix);
    if (fnEl)   fnEl.textContent   = '✓ ' + filename;
    if (cardEl) cardEl.classList.add('has-file');
    _checkReady();
  }

  function _checkReady() {
    const btn = Utils.el('go-btn');
    if (btn) btn.disabled = !Store.hasAny();
  }

  /* ── Launch dashboard ── */
  function launch() {
    Utils.setProgress(30);

    // Gather all dates to determine initial range
    const allDates = [];
    const raw = Store.getAll();

    if (raw.tw)           raw.tw.forEach(r => { if (r._date) allDates.push(r._date); });
    if (raw.li_content)   raw.li_content.metrics.forEach(r => { if (r._date) allDates.push(r._date); });
    if (raw.li_followers) raw.li_followers.forEach(r => { if (r._date) allDates.push(r._date); });
    if (raw.yt)           raw.yt.daily.forEach(r => { if (r._date) allDates.push(r._date); });

    allDates.sort((a, b) => a - b);

    const dataEnd   = allDates.length ? allDates[allDates.length - 1] : new Date();
    const dataStart = allDates.length ? allDates[0] : new Date();

    // Default to last 90 days (or all data if shorter)
    const defaultFrom = new Date(dataEnd);
    defaultFrom.setDate(defaultFrom.getDate() - 89);
    const from = defaultFrom < dataStart ? dataStart : defaultFrom;

    Filters.set(from, dataEnd);

    Utils.el('upload-screen').style.display = 'none';
    Utils.el('dashboard').style.display     = 'block';

    Utils.setProgress(70);
    App.renderAll();
    Utils.setProgress(100);
    setTimeout(() => Utils.setProgress(0), 600);
  }

  function showUploadScreen() {
    Utils.el('dashboard').style.display     = 'none';
    Utils.el('upload-screen').style.display = 'flex';
  }

  /* ── Load from pre-generated data/data.js ── */
  function loadDemo() {
    if (typeof DATA === 'undefined') {
      alert('data/data.js not found. Run scripts/generate_data.py to regenerate it.');
      return;
    }
    _loadDATA(DATA);
  }

  /* ── Auto-start: called on page load if DATA constant exists ── */
  function autoLoad() {
    if (typeof DATA !== 'undefined') {
      _loadDATA(DATA);
      return true;
    }
    return false;
  }

  /* ── Core loader — attaches _date, sets store, renders ── */
  function _loadDATA(src) {
    function withDates(rows, key) {
      return (rows || []).map(r => ({ ...r, _date: Utils.parseDate(r[key] || r.Date || r.date) }));
    }

    Store.set('tw',           withDates(src.tw, 'Date'));
    Store.set('li_content', {
      metrics: withDates(src.li_content.metrics, 'Date'),
      posts:   src.li_content.posts || [],
    });
    Store.set('li_followers', withDates(src.li_followers, 'Date'));
    Store.set('yt', {
      totals: src.yt.totals || null,
      daily:  withDates(src.yt.daily, 'Date'),
      videos: src.yt.videos || [],
    });

    _markDone('tw',  'Twitter_Impressions.csv');
    _markDone('li',  'Linkedin_Content_Analytics.xls');
    _markDone('lif', 'Linkedin_Follower_Analytics.xls');
    _markDone('yt',  'Youtube_Content_Chart.xlsx');

    // Determine date range from data
    const allDates = [];
    (src.tw || []).forEach(r => { const d = Utils.parseDate(r.Date); if (d) allDates.push(d); });
    (src.li_content.metrics || []).forEach(r => { const d = Utils.parseDate(r.Date); if (d) allDates.push(d); });
    (src.yt.daily || []).forEach(r => { const d = Utils.parseDate(r.Date); if (d) allDates.push(d); });
    allDates.sort((a, b) => a - b);

    const dataStart = allDates[0] || new Date('2026-01-01');
    const dataEnd   = allDates[allDates.length - 1] || new Date();
    Filters.set(dataStart, dataEnd);

    // Activate "All" preset button
    document.querySelectorAll('.preset-pill').forEach(b => b.classList.remove('active'));
    const allBtn = document.querySelector('.preset-pill:last-of-type');
    if (allBtn) allBtn.classList.add('active');

    Utils.el('upload-screen').style.display = 'none';
    Utils.el('dashboard').style.display     = 'block';

    App.renderAll();
  }

  return { onDrag, offDrag, onDrop, handleFile, launch, showUploadScreen, loadDemo, autoLoad };

})();
/* ════════════════════════════════════════
   js/filters.js  —  Date range state
   ════════════════════════════════════════ */

const Filters = (() => {

  let _from = new Date();
  let _to   = new Date();

  function get() { return { from: _from, to: _to }; }

  function set(from, to) {
    _from = from instanceof Date ? from : new Date(from);
    _to   = to   instanceof Date ? to   : new Date(to);
    _syncUI();
  }

  function inRange(d) {
    return Utils.inRange(d, _from, _to);
  }

  function setPreset(days, btn) {
    // Update active button style
    document.querySelectorAll('.preset-pill').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');

    // Determine "to" from current d-to input or today
    const toInput = Utils.el('d-to');
    const toVal   = toInput?.value ? new Date(toInput.value) : new Date();
    _to = isNaN(toVal) ? new Date() : toVal;

    if (days === 9999) {
      // Find earliest date in store
      const allDates = _collectAllDates();
      allDates.sort((a, b) => a - b);
      _from = allDates.length ? allDates[0] : new Date(_to);
      _from.setFullYear(_from.getFullYear() - 1);
    } else {
      _from = new Date(_to);
      _from.setDate(_from.getDate() - (days - 1));
    }

    _syncUI();
    App.renderAll();
  }

  function applyCustom() {
    const fromInput = Utils.el('d-from');
    const toInput   = Utils.el('d-to');

    const f = new Date(fromInput?.value || '');
    const t = new Date(toInput?.value   || '');

    if (isNaN(f) || isNaN(t)) {
      alert('Please enter valid from and to dates.');
      return;
    }
    if (f > t) {
      alert('"From" date must be before "to" date.');
      return;
    }

    _from = f;
    _to   = t;

    document.querySelectorAll('.preset-pill').forEach(b => b.classList.remove('active'));
    _syncUI();
    App.renderAll();
  }

  function _syncUI() {
    const fromEl = Utils.el('d-from');
    const toEl   = Utils.el('d-to');
    const infoEl = Utils.el('range-info');

    if (fromEl) fromEl.value = Utils.fmtDate(_from);
    if (toEl)   toEl.value   = Utils.fmtDate(_to);

    if (infoEl) {
      const days = Math.round((_to - _from) / 86400000) + 1;
      infoEl.textContent = days + ' days selected';
    }
  }

  function _collectAllDates() {
    const dates = [];
    const raw   = Store.getAll();

    (raw.tw           || []).forEach(r => { if (r._date) dates.push(r._date); });
    (raw.li_content?.metrics || []).forEach(r => { if (r._date) dates.push(r._date); });
    (raw.li_followers || []).forEach(r => { if (r._date) dates.push(r._date); });
    (raw.yt?.daily    || []).forEach(r => { if (r._date) dates.push(r._date); });

    return dates;
  }

  /* Filter helpers — return in-range rows from each source */
  function tw()          { return (Store.get('tw')                  || []).filter(r => inRange(r._date)); }
  function liMetrics()   { return (Store.get('li_content')?.metrics || []).filter(r => inRange(r._date)); }
  function liPosts()     { return  Store.get('li_content')?.posts   || []; }  // posts have no date filtering (static)
  function liFollowers() { return (Store.get('li_followers')        || []).filter(r => inRange(r._date)); }
  function ytDaily()     { return (Store.get('yt')?.daily           || []).filter(r => inRange(r._date)); }
  function ytVideos()    { return  Store.get('yt')?.videos          || []; }  // static per-video data

  return { get, set, inRange, setPreset, applyCustom, tw, liMetrics, liPosts, liFollowers, ytDaily, ytVideos };

})();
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
/* ════════════════════════════════════════
   js/slidepanel.js
   Slide-in detail panel system.
   Called by chart onClick handlers across
   all platform panels.
   ════════════════════════════════════════ */

const SlidePanel = (() => {

  let _isOpen = false;

  /* ── Bootstrap DOM (called once from app.js) ── */
  function init() {
    // Overlay
    const overlay = document.createElement('div');
    overlay.className = 'sp-overlay';
    overlay.id = 'sp-overlay';
    overlay.addEventListener('click', close);
    document.body.appendChild(overlay);

    // Panel shell
    const panel = document.createElement('div');
    panel.className = 'slide-panel';
    panel.id = 'slide-panel';
    panel.innerHTML = `
      <div class="sp-header" id="sp-header">
        <div style="flex:1;min-width:0">
          <div class="sp-platform-tag" id="sp-platform-tag"></div>
          <div class="sp-title" id="sp-title"></div>
        </div>
        <button class="sp-close" onclick="SlidePanel.close()">×</button>
      </div>
      <div class="sp-body" id="sp-body"></div>`;
    document.body.appendChild(panel);

    // Close on Escape
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  }

  /* ── Open with content ── */
  function open(platformColor, platformLabel, title, bodyHTML) {
    const overlay = Utils.el('sp-overlay');
    const panel   = Utils.el('slide-panel');
    const tag     = Utils.el('sp-platform-tag');
    const ttl     = Utils.el('sp-title');
    const body    = Utils.el('sp-body');

    if (!panel) return;

    tag.innerHTML  = `<span class="sp-platform-dot" style="background:${platformColor}"></span>${platformLabel}`;
    ttl.textContent = title;
    body.innerHTML  = bodyHTML;

    overlay.classList.add('open');
    panel.classList.add('open');
    _isOpen = true;
  }

  function close() {
    const overlay = Utils.el('sp-overlay');
    const panel   = Utils.el('slide-panel');
    if (!panel) return;
    overlay.classList.remove('open');
    panel.classList.remove('open');
    _isOpen = false;
  }

  /* ════════════════════════════════════════
     PLATFORM-SPECIFIC PANEL BUILDERS
     ════════════════════════════════════════ */

  /* ── Twitter: show day summary ── */
  function showTwitterDay(row) {
    if (!row) return;
    const date     = row.Date || Utils.fmtDate(row._date);
    const imp      = +row.Impressions  || 0;
    const eng      = +row.Engagements  || 0;
    const likes    = +row.Likes        || 0;
    const reposts  = +row.Reposts      || 0;
    const bookmarks= +row.Bookmarks    || 0;
    const follows  = +row['New follows'] || 0;
    const replies  = +row.Replies      || 0;
    const pv       = +row['Profile visits'] || 0;
    const media    = +row['Media views'] || 0;
    const engRate  = imp ? (eng / imp * 100).toFixed(2) + '%' : '—';

    // Cross-reference: LinkedIn / YouTube posts from nearby dates
    const nearbyLI = _nearbyLinkedIn(row._date, 2);
    const nearbyYT = _nearbyYouTube(row._date, 2);

    const body = `
      <div class="sp-insight">
        <strong>${date}</strong> — Engagement rate <strong>${engRate}</strong>
        ${imp > 1000 ? ' · <strong style="color:var(--green)">High-reach day</strong>' : ''}
      </div>

      <div class="sp-section-label">Day metrics</div>
      <div class="sp-metrics">
        ${_metric('Impressions',   Utils.fmtN(imp),      'tw')}
        ${_metric('Engagements',   Utils.fmtN(eng),      'tw')}
        ${_metric('Likes',         likes,                 '')}
        ${_metric('Reposts',       reposts,               '')}
        ${_metric('Bookmarks',     bookmarks,             '')}
        ${_metric('New follows',   follows,               'green')}
        ${_metric('Replies',       replies,               '')}
        ${_metric('Profile visits',pv,                   '')}
        ${_metric('Media views',   media,                 '')}
      </div>

      ${nearbyLI.length ? `
        <div class="sp-divider"></div>
        <div class="sp-section-label">LinkedIn posts around this date</div>
        ${nearbyLI.map(p => _liPostMini(p)).join('')}
      ` : ''}

      ${nearbyYT.length ? `
        <div class="sp-divider"></div>
        <div class="sp-section-label">YouTube videos around this date</div>
        ${nearbyYT.map(v => _ytVideoMini(v)).join('')}
      ` : ''}`;

    open('var(--tw)', 'Twitter / X', date, body);
  }

  /* ── LinkedIn: show post detail ── */
  function showLinkedInPost(post) {
    if (!post) return;

    const keys    = Object.keys(post);
    const titleK  = keys.find(k => k.toLowerCase().includes('post title') || k.toLowerCase().includes('title')) || keys[0];
    const impK    = keys.find(k => k.toLowerCase().includes('impression')) || '';
    const engK    = keys.find(k => k.toLowerCase().includes('engagement') && k.toLowerCase().includes('rate')) || '';
    const clkK    = keys.find(k => k.toLowerCase().includes('click')) || '';
    const likeK   = keys.find(k => k.toLowerCase().includes('like')) || '';
    const repK    = keys.find(k => k.toLowerCase().includes('repost')) || '';
    const dateK   = keys.find(k => k.toLowerCase().includes('created') || k.toLowerCase().includes('date')) || '';
    const bodyK   = keys.find(k => k.toLowerCase().includes('body') || k.toLowerCase().includes('content') || k.toLowerCase().includes('text')) || '';
    // LinkedIn exports often put the full post text in the title column (it IS the title)
    const fullText= post[titleK] || '';

    const imp  = +post[impK]  || 0;
    const eng  = (+post[engK] || 0) * 100;
    const clk  = +post[clkK] || 0;
    const lk   = +post[likeK] || 0;
    const rep  = +post[repK] || 0;
    const date = post[dateK] || '';

    const displayTitle = Utils.cleanTitle(fullText).slice(0, 80) || 'LinkedIn post';

    const body = `
      <div class="sp-insight">
        Posted <strong>${date}</strong>
        · Eng. rate <strong style="color:${eng > 10 ? 'var(--green)' : eng > 6 ? 'var(--amber)' : 'var(--muted)'}">${eng.toFixed(1)}%</strong>
      </div>

      <div class="sp-section-label">Post performance</div>
      <div class="sp-metrics">
        ${_metric('Impressions',    Utils.fmtN(imp), 'li')}
        ${_metric('Eng. rate',      eng.toFixed(1)+'%', eng > 8 ? 'green' : 'amber')}
        ${_metric('Clicks',         clk, '')}
        ${_metric('Likes',          lk,  '')}
        ${_metric('Reposts',        rep, '')}
      </div>

      <div class="sp-divider"></div>
      <div class="sp-section-label">Full post text</div>
      <div class="sp-post-text" id="sp-post-text">${_escapeHTML(fullText)}</div>
      <button class="sp-expand-btn" onclick="SlidePanel.toggleExpand()">Show full text ↓</button>`;

    open('var(--li)', 'LinkedIn', displayTitle, body);
  }

  /* ── YouTube: show video detail ── */
  function showYouTubeVideo(video) {
    if (!video) return;

    const title  = String(video['Video title'] || '').trim();
    const views  = +video.Views || 0;
    const watch  = +video['Watch time (hours)'] || 0;
    const ctr    = +video['Impressions click-through rate (%)'] || 0;
    const imp    = +video.Impressions || 0;
    const subs   = +video.Subscribers || 0;
    const dur    = +video.Duration || 0;
    const isShort= dur > 0 && dur < 90;
    const pubDate= video['Video publish time'] || '';

    // Performance vs channel average
    const allVids = Store.get('yt')?.videos || [];
    const avgViews= Utils.avg(allVids.map(v => +v.Views || 0));
    const avgCTR  = Utils.avg(allVids.filter(v => +v['Impressions click-through rate (%)'] > 0).map(v => +v['Impressions click-through rate (%)'] || 0));
    const vsAvgV  = avgViews ? ((views / avgViews - 1) * 100).toFixed(0) : 0;
    const vsAvgC  = avgCTR  ? ((ctr   / avgCTR   - 1) * 100).toFixed(0) : 0;

    const typeLabel = isShort ? 'Short' : 'Long-form';
    const typeColor = isShort ? 'var(--green)' : 'var(--accent)';

    const body = `
      <div class="sp-insight">
        Published <strong>${pubDate}</strong>
        · <span style="color:${typeColor};font-weight:600">${typeLabel}</span>
        · Duration: <strong>${_fmtDuration(dur)}</strong>
      </div>

      <div class="sp-section-label">Video performance</div>
      <div class="sp-metrics">
        ${_metric('Views',       Utils.fmtN(views), 'yt')}
        ${_metric('Watch time',  watch.toFixed(2)+'h', '')}
        ${_metric('CTR',         ctr.toFixed(2)+'%', ctr > 4 ? 'green' : ctr > 2 ? 'amber' : '')}
        ${_metric('Impressions', Utils.fmtN(imp),   '')}
        ${_metric('Subscribers', '+'+subs,           subs > 2 ? 'green' : '')}
      </div>

      <div class="sp-divider"></div>
      <div class="sp-section-label">vs. channel average</div>
      <div class="sp-metrics">
        ${_metricDelta('Views vs avg',  vsAvgV)}
        ${_metricDelta('CTR vs avg',    vsAvgC)}
      </div>

      ${title.toLowerCase().includes('short') || isShort ? '' : `
        <div class="sp-divider"></div>
        <div class="sp-section-label">Content topic</div>
        <div style="font-size:12px;color:var(--dim);line-height:1.6;background:#1a1e28;border:1px solid rgba(255,255,255,0.06);border-radius:10px;padding:12px 14px">${_escapeHTML(title)}</div>
      `}`;

    open('var(--yt)', 'YouTube', title, body);
  }

  /* ── YouTube: show multiple videos for a clicked day ── */
  function showYouTubeDay(date, videoList) {
    const fmtDate = Utils.fmtDate(date);
    const sorted  = [...videoList].sort((a, b) => (+b.Views || 0) - (+a.Views || 0));

    const body = `
      <div class="sp-insight">
        <strong>${fmtDate}</strong> · ${sorted.length} video${sorted.length !== 1 ? 's' : ''} received views
      </div>
      <div class="sp-section-label">Videos — click to expand</div>
      ${sorted.map((v, i) => {
        const views = +v.Views || 0;
        const dur   = +v.Duration || 0;
        const isS   = dur > 0 && dur < 90;
        return `
          <div class="sp-video-item" onclick="SlidePanel.showYouTubeVideo(${JSON.stringify(v).replace(/"/g, '&quot;')})">
            <div class="sp-video-rank">${i + 1}</div>
            <div class="sp-video-info">
              <div class="sp-video-title">${String(v['Video title'] || '').slice(0, 70)}</div>
              <div class="sp-video-stats">
                <span class="sp-stat"><strong>${Utils.fmtN(views)}</strong> views</span>
                <span class="sp-stat"><strong>${(+v['Watch time (hours)'] || 0).toFixed(2)}h</strong> watch</span>
                <span class="sp-stat"><strong>${(+v['Impressions click-through rate (%)'] || 0).toFixed(2)}%</strong> CTR</span>
                <span class="pill ${isS ? 'pill-short' : 'pill-long'}" style="font-size:10px">${isS ? 'Short' : 'Long-form'}</span>
              </div>
            </div>
          </div>`;
      }).join('')}`;

    open('var(--yt)', 'YouTube', fmtDate + ' — Top videos', body);
  }

  /* ── Expand/collapse post text ── */
  function toggleExpand() {
    const el  = Utils.el('sp-post-text');
    const btn = document.querySelector('.sp-expand-btn');
    if (!el) return;
    el.classList.toggle('expanded');
    btn.textContent = el.classList.contains('expanded') ? 'Collapse ↑' : 'Show full text ↓';
  }

  /* ════════════════════════════════════════
     HELPERS
     ════════════════════════════════════════ */

  function _metric(label, value, colorClass) {
    return `<div class="sp-metric">
      <div class="sp-metric-label">${label}</div>
      <div class="sp-metric-value ${colorClass}">${value}</div>
    </div>`;
  }

  function _metricDelta(label, pct) {
    const n   = +pct;
    const cls = n > 0 ? 'green' : n < 0 ? '' : '';
    const sign= n > 0 ? '+' : '';
    return `<div class="sp-metric">
      <div class="sp-metric-label">${label}</div>
      <div class="sp-metric-value ${cls}">${sign}${pct}%</div>
    </div>`;
  }

  function _liPostMini(p) {
    const keys   = Object.keys(p);
    const titleK = keys.find(k => k.toLowerCase().includes('title')) || keys[0];
    const impK   = keys.find(k => k.toLowerCase().includes('impression')) || '';
    const engK   = keys.find(k => k.toLowerCase().includes('engagement') && k.toLowerCase().includes('rate')) || '';
    const dateK  = keys.find(k => k.toLowerCase().includes('created') || k.toLowerCase().includes('date')) || '';
    const title  = Utils.cleanTitle(p[titleK] || '').slice(0, 60);
    const imp    = Utils.fmtN(+p[impK] || 0);
    const eng    = ((+p[engK] || 0) * 100).toFixed(1);
    const date   = p[dateK] || '';
    return `<div class="sp-video-item" onclick="SlidePanel.showLinkedInPost(${_jsonAttr(p)})">
      <div class="sp-video-info">
        <div class="sp-video-title"><span class="pill pill-li" style="margin-right:5px">LI</span>${title}</div>
        <div class="sp-video-stats">
          <span class="sp-stat"><strong>${imp}</strong> impressions</span>
          <span class="sp-stat"><strong>${eng}%</strong> eng.</span>
          <span class="sp-stat">${date}</span>
        </div>
      </div>
    </div>`;
  }

  function _ytVideoMini(v) {
    const title = String(v['Video title'] || '').slice(0, 60);
    const views = Utils.fmtN(+v.Views || 0);
    const pub   = v['Video publish time'] || '';
    return `<div class="sp-video-item" onclick="SlidePanel.showYouTubeVideo(${_jsonAttr(v)})">
      <div class="sp-video-info">
        <div class="sp-video-title"><span class="pill pill-yt" style="margin-right:5px">YT</span>${title}</div>
        <div class="sp-video-stats">
          <span class="sp-stat"><strong>${views}</strong> views</span>
          <span class="sp-stat">${pub}</span>
        </div>
      </div>
    </div>`;
  }

  function _nearbyLinkedIn(date, windowDays) {
    const posts = Store.get('li_content')?.posts || [];
    if (!date || !posts.length) return [];
    const keys  = Object.keys(posts[0] || {});
    const dateK = keys.find(k => k.toLowerCase().includes('created') || k.toLowerCase().includes('date')) || '';
    return posts.filter(p => {
      const d = Utils.parseDate(p[dateK]);
      return d && Math.abs(d - date) <= windowDays * 86400000;
    }).slice(0, 3);
  }

  function _nearbyYouTube(date, windowDays) {
    const vids = Store.get('yt')?.videos || [];
    if (!date || !vids.length) return [];
    return vids.filter(v => {
      const d = Utils.parseDate(v['Video publish time']);
      return d && Math.abs(d - date) <= windowDays * 86400000;
    }).slice(0, 3);
  }

  function _fmtDuration(secs) {
    if (!secs) return '—';
    if (secs < 60) return secs + 's';
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return m + 'm ' + (s ? s + 's' : '');
  }

  function _escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function _jsonAttr(obj) {
    // Safe JSON for inline onclick attr
    return "JSON.parse(decodeURIComponent('" + encodeURIComponent(JSON.stringify(obj)) + "'))";
  }

  return {
    init,
    open,
    close,
    toggleExpand,
    showTwitterDay,
    showLinkedInPost,
    showYouTubeVideo,
    showYouTubeDay,
  };

})();
/* ════════════════════════════════════════
   js/panels/overview.js  —  Overview tab
   ════════════════════════════════════════ */

const PanelOverview = (() => {

  function render() {
    const el = Utils.el('panel-overview');

    const twD  = Filters.tw();
    const liD  = Filters.liMetrics();
    const ytD  = Filters.ytDaily();
    const lifD = Filters.liFollowers();

    // ── KPI values ──
    const twImp  = Utils.sum(twD.map(r => +r.Impressions || 0));
    const liImp  = Utils.sum(liD.map(r => _liImpVal(r)));
    const ytV    = Utils.sum(ytD.map(r => +r.Views || 0));
    const liFol  = Utils.sum(lifD.map(r => Math.max(0, +r['Organic followers'] || 0)));
    const twFol  = Utils.sum(twD.map(r => +r['New follows'] || 0));
    const ytSubs = Store.get('yt')?.totals?.Subscribers
                ?? Utils.sum((Store.get('yt')?.videos || []).map(v => +v.Subscribers || 0));

    el.innerHTML = `
      <div class="section-hd">
        <div class="section-title">All platforms</div>
        <div class="section-desc">Cross-platform reach for the selected period</div>
      </div>

      <div class="kpi-grid">
        ${Utils.kpiHTML('Twitter impressions',  twImp,  'tw')}
        ${Utils.kpiHTML('LinkedIn impressions', liImp,  'li')}
        ${Utils.kpiHTML('YouTube views',        ytV,    'yt')}
        ${Utils.kpiHTML('LI new followers',     liFol,  'gn')}
        ${Utils.kpiHTML('Twitter new follows',  twFol,  'tw')}
        ${Utils.kpiHTML('YT subscribers',       ytSubs, 'yt')}
      </div>

      <div class="row c2">
        <div class="card">
          <div class="card-hd">
            <div class="card-title">Daily impressions — Twitter vs LinkedIn</div>
            <div class="card-desc">Filtered to selected period</div>
          </div>
          <div class="legend">
            <div class="leg-item"><span class="leg-dot" style="background:var(--tw)"></span>Twitter</div>
            <div class="leg-item"><span class="leg-dot leg-dot-dashed" style="background:var(--li)"></span>LinkedIn</div>
          </div>
          <div class="chart-wrap" style="height:200px"><canvas id="ov-imp"></canvas></div>
        </div>

        <div class="card">
          <div class="card-hd">
            <div class="card-title">Platform reach share</div>
            <div class="card-desc">Impressions distribution</div>
          </div>
          <div class="donut-row" style="margin-top:16px">
            <div style="width:130px;height:130px;flex-shrink:0"><canvas id="ov-donut"></canvas></div>
            <div class="donut-labels" id="ov-donut-lbl"></div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-hd">
          <div class="card-title">YouTube daily views</div>
          <div class="card-desc">Total views across all videos per day</div>
        </div>
        <div class="chart-wrap" style="height:150px"><canvas id="ov-yt"></canvas></div>
      </div>`;

    // ── Charts ──
    _drawImpressionsChart(twD, liD);
    _drawDonut(twImp, liImp, ytV);
    if (ytD.length) _drawYtBar(ytD);
  }

  function _drawImpressionsChart(twD, liD) {
    if (!twD.length && !liD.length) return;

    // Merge date labels
    const twMap = {}, liMap = {};
    twD.forEach(r => { twMap[Utils.fmtDate(r._date)] = +r.Impressions || 0; });
    liD.forEach(r => { liMap[Utils.fmtDate(r._date)] = _liImpVal(r); });

    const allDates = [...new Set([
      ...Object.keys(twMap),
      ...Object.keys(liMap),
    ])].sort();

    const labels  = allDates.map(d => d.slice(5));
    const twData  = allDates.map(d => twMap[d] || 0);
    const liData  = allDates.map(d => liMap[d] || 0);

    Charts.make('ov-imp', {
      type: 'line',
      data: {
        labels,
        datasets: [
          Charts.line(twData, '#1d9bf0', { yAxisID: 'y' }),
          Charts.line(liData, '#0a66c2', { yAxisID: 'y1', borderDash: [5,3] }),
        ],
      },
      options: {
        ...Charts.DEFAULTS,
        scales: {
          x:  { ...Charts.DEFAULTS.scales.x },
          y:  { ...Charts.DEFAULTS.scales.y, position: 'left' },
          y1: { ...Charts.DEFAULTS.scales.y, position: 'right', grid: { display: false } },
        },
      },
    });
  }

  function _drawDonut(twImp, liImp, ytV) {
    Charts.donut(
      'ov-donut',
      ['Twitter','LinkedIn','YouTube'],
      [twImp, liImp, ytV],
      ['#1d9bf0','#0a66c2','#ff4444'],
      'ov-donut-lbl'
    );
  }

  function _drawYtBar(ytD) {
    Charts.barChart(
      'ov-yt',
      ytD.map(r => Utils.fmtDate(r._date).slice(5)),
      [Charts.bar(ytD.map(r => +r.Views || 0), '#ff4444')],
    );
  }

  // Flexible key for LinkedIn impressions
  function _liImpVal(r) {
    const key = Object.keys(r).find(k =>
      k.toLowerCase().includes('impression') && k.toLowerCase().includes('total')
    ) || 'Imp_total';
    return +r[key] || 0;
  }

  return { render };

})();
/* ════════════════════════════════════════
   js/panels/twitter.js  —  Twitter tab
   Click a chart point → slide panel shows
   that day's full metrics breakdown.
   ════════════════════════════════════════ */

const PanelTwitter = (() => {

  let _activeMetric = 'Impressions';
  let _twData = [];    // store filtered rows so onClick can look them up

  const METRICS = [
    'Impressions', 'Likes', 'Reposts',
    'Bookmarks', 'New follows', 'Media views',
  ];

  function render() {
    const el  = Utils.el('panel-twitter');
    _twData   = Filters.tw();

    if (!Store.get('tw')) {
      el.innerHTML = Utils.emptyState('No Twitter / X file uploaded');
      return;
    }

    const totImp     = Utils.sum(_twData.map(r => +r.Impressions  || 0));
    const totEng     = Utils.sum(_twData.map(r => +r.Engagements  || 0));
    const totLikes   = Utils.sum(_twData.map(r => +r.Likes        || 0));
    const totRep     = Utils.sum(_twData.map(r => +r.Reposts      || 0));
    const totBk      = Utils.sum(_twData.map(r => +r.Bookmarks    || 0));
    const totFol     = Utils.sum(_twData.map(r => +r['New follows'] || 0));
    const totReplies = Utils.sum(_twData.map(r => +r.Replies      || 0));
    const totPV      = Utils.sum(_twData.map(r => +r['Profile visits'] || 0));
    const engRate    = totImp ? (totEng / totImp * 100).toFixed(1) + '%' : '—';

    el.innerHTML = `
      <div class="section-hd">
        <div class="section-title">Twitter / X</div>
        <div class="section-desc">Impressions, engagement, and follower growth</div>
      </div>

      <div class="kpi-grid">
        ${Utils.kpiHTML('Total impressions', totImp,   'tw')}
        ${Utils.kpiHTML('Total engagements', totEng,   'tw')}
        ${Utils.kpiHTML('Avg eng. rate',     engRate,  'am')}
        ${Utils.kpiHTML('Likes',             totLikes, 'am')}
        ${Utils.kpiHTML('Reposts',           totRep,   'am')}
        ${Utils.kpiHTML('New follows',       totFol,   'gn')}
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="card-hd">
          <div class="card-title">Daily trend</div>
          <div class="card-desc">Select a metric · Click any point for full day details</div>
        </div>
        <div class="metric-row" id="tw-metric-row">
          ${METRICS.map(m => `
            <button class="m-btn ${m === _activeMetric ? 'active' : ''}"
                    onclick="PanelTwitter.setMetric('${m}', this)">
              ${m}
            </button>`).join('')}
        </div>
        <div class="legend">
          <div class="leg-item"><span class="leg-dot" style="background:var(--tw)"></span>
            <span id="tw-metric-lbl">${_activeMetric}</span>
          </div>
          <div class="leg-item"><span class="leg-dot" style="background:var(--amber)"></span>Engagements</div>
        </div>
        <div class="chart-wrap" style="height:220px"><canvas id="tw-main"></canvas></div>
        <div class="chart-click-hint">Click any data point to see that day's full breakdown</div>
      </div>

      <div class="row c2">
        <div class="card">
          <div class="card-hd">
            <div class="card-title">Engagement breakdown</div>
            <div class="card-desc">Cumulative split for selected period</div>
          </div>
          <div class="donut-row" style="margin-top:10px">
            <div style="width:120px;height:120px;flex-shrink:0"><canvas id="tw-donut"></canvas></div>
            <div class="donut-labels" id="tw-donut-lbl"></div>
          </div>
        </div>
        <div class="card">
          <div class="card-hd">
            <div class="card-title">Day-of-week impressions</div>
            <div class="card-desc">Average impressions per weekday</div>
          </div>
          <div id="tw-heatmap"></div>
        </div>
      </div>`;

    _drawMain(_twData);

    Charts.donut(
      'tw-donut',
      ['Replies','Likes','Reposts','Bookmarks','Profile visits'],
      [totReplies, totLikes, totRep, totBk, totPV],
      ['#1d9bf0','#378add','#5b8def','#85b7eb','#b5d4f4'],
      'tw-donut-lbl'
    );

    Charts.dowHeatmap('tw-heatmap', _twData, r => r._date, r => +r.Impressions || 0);
  }

  function _drawMain(twD) {
    const labels = twD.map(r => Utils.fmtDateShort(r._date));

    Charts.make('tw-main', {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            ...Charts.line(twD.map(r => +r[_activeMetric] || 0), '#1d9bf0', { yAxisID: 'y' }),
            pointRadius: 4,
            pointHoverRadius: 7,
            pointBackgroundColor: '#1d9bf0',
            pointHoverBackgroundColor: '#fff',
            pointHoverBorderColor: '#1d9bf0',
            pointHoverBorderWidth: 2,
          },
          {
            ...Charts.line(twD.map(r => +r.Engagements || 0), '#f59e0b', {
              yAxisID: 'y1',
              borderDash: [5,3],
              backgroundColor: 'rgba(245,158,11,0.04)',
            }),
            pointRadius: 3,
            pointHoverRadius: 6,
            pointBackgroundColor: '#f59e0b',
          },
        ],
      },
      options: {
        ...Charts.DEFAULTS,
        cursor: 'pointer',
        scales: {
          x:  { ...Charts.DEFAULTS.scales.x },
          y:  { ...Charts.DEFAULTS.scales.y, position: 'left' },
          y1: { ...Charts.DEFAULTS.scales.y, position: 'right', grid: { display: false } },
        },
        onClick(event, elements) {
          if (!elements.length) return;
          const idx = elements[0].index;
          const row = _twData[idx];
          if (row) SlidePanel.showTwitterDay(row);
        },
        onHover(event, elements) {
          event.native.target.style.cursor = elements.length ? 'pointer' : 'default';
        },
      },
    });
  }

  function setMetric(metric, btn) {
    _activeMetric = metric;
    document.querySelectorAll('#tw-metric-row .m-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const lbl = Utils.el('tw-metric-lbl');
    if (lbl) lbl.textContent = metric;
    _twData = Filters.tw();
    _drawMain(_twData);
  }

  return { render, setMetric };

})();
/* ════════════════════════════════════════
   js/panels/linkedin.js  —  LinkedIn tab
   Click chart bar → slide panel shows
   post detail for posts near that date.
   Click table row → slide panel shows
   full post text + all metrics.
   ════════════════════════════════════════ */

const PanelLinkedIn = (() => {

  let _sort  = { col: 'impressions', dir: -1 };
  let _liD   = [];   // filtered daily metrics
  let _posts = [];   // all posts

  function render() {
    const el  = Utils.el('panel-linkedin');
    _liD      = Filters.liMetrics();
    _posts    = Filters.liPosts();
    const lifD= Filters.liFollowers();

    if (!Store.get('li_content')) {
      el.innerHTML = Utils.emptyState('No LinkedIn Content file uploaded');
      return;
    }

    // Flexible column key lookup
    const sample   = _liD[0] || {};
    const ImpKey   = _findKey(sample, ['impression','total'], 'Imp_total');
    const ClkKey   = _findKey(sample, ['click','total'],      'Clicks_total');
    const ReactKey = _findKey(sample, ['reaction','total'],   'React_total');
    const EngKey   = _findKey(sample, ['engagement','total'], 'EngRate_total');

    const totImp   = Utils.sum(_liD.map(r => +r[ImpKey]   || 0));
    const totClk   = Utils.sum(_liD.map(r => +r[ClkKey]   || 0));
    const totReact = Utils.sum(_liD.map(r => +r[ReactKey] || 0));
    const avgEng   = Utils.avg(_liD.filter(r => +r[EngKey] > 0).map(r => +r[EngKey] * 100));
    const newFol   = Utils.sum(lifD.map(r => Math.max(0, +r['Organic followers'] || 0)));

    el.innerHTML = `
      <div class="section-hd">
        <div class="section-title">LinkedIn</div>
        <div class="section-desc">Organic reach, engagement rate, follower growth</div>
      </div>

      <div class="kpi-grid">
        ${Utils.kpiHTML('Total impressions', totImp,                'li')}
        ${Utils.kpiHTML('Total clicks',      totClk,                'li')}
        ${Utils.kpiHTML('Reactions',         totReact,              'am')}
        ${Utils.kpiHTML('New followers',     newFol,                'gn')}
        ${Utils.kpiHTML('Avg eng. rate',     avgEng.toFixed(1)+'%', 'am')}
        ${Utils.kpiHTML('Posts tracked',     _posts.length,         'acc')}
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="card-hd">
          <div class="card-title">Daily impressions & engagement rate</div>
          <div class="card-desc">Bars = impressions · Line = eng. rate % · Click a bar to see posts from that date</div>
        </div>
        <div class="legend">
          <div class="leg-item"><span class="leg-dot" style="background:var(--li)"></span>Impressions</div>
          <div class="leg-item"><span class="leg-dot" style="background:var(--amber)"></span>Eng. rate %</div>
        </div>
        <div class="chart-wrap" style="height:200px"><canvas id="li-main"></canvas></div>
        <div class="chart-click-hint">Click any bar to see posts published around that date</div>
      </div>

      <div class="row c2">
        <div class="card">
          <div class="card-hd">
            <div class="card-title">Day-of-week engagement rate</div>
            <div class="card-desc">Average engagement rate by weekday</div>
          </div>
          <div id="li-heatmap"></div>
        </div>
        <div class="card">
          <div class="card-hd">
            <div class="card-title">New followers per day</div>
            <div class="card-desc">Organic follower gains in period</div>
          </div>
          <div class="chart-wrap" style="height:160px"><canvas id="li-fol"></canvas></div>
        </div>
      </div>

      ${_posts.length ? `
      <div class="card" style="margin-bottom:16px">
        <div class="card-hd">
          <div class="card-title">Post performance</div>
          <div class="card-desc">Click any row to view full post + metrics · Click headers to sort</div>
        </div>
        <div class="tbl-wrap" id="li-tbl"></div>
      </div>` : ''}`;

    // Main chart
    const labels = _liD.map(r => Utils.fmtDateShort(r._date));
    Charts.make('li-main', {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            ...Charts.bar(_liD.map(r => +r[ImpKey] || 0), '#0a66c2', { yAxisID: 'y' }),
            hoverBackgroundColor: 'rgba(10,102,194,0.95)',
          },
          {
            ...Charts.line(
              _liD.map(r => (+r[EngKey] || 0) * 100),
              '#f59e0b',
              { fill: false, backgroundColor: 'transparent' }
            ),
            type: 'line',
            yAxisID: 'y1',
            pointRadius: 3,
            pointHoverRadius: 6,
            pointBackgroundColor: '#f59e0b',
          },
        ],
      },
      options: {
        ...Charts.DEFAULTS,
        scales: {
          x:  { ...Charts.DEFAULTS.scales.x },
          y:  { ...Charts.DEFAULTS.scales.y, position: 'left' },
          y1: {
            ...Charts.DEFAULTS.scales.y,
            position: 'right',
            grid: { display: false },
            ticks: { ...Charts.DEFAULTS.scales.y.ticks, callback: v => v.toFixed(1) + '%' },
          },
        },
        onClick(event, elements) {
          if (!elements.length) return;
          const idx  = elements[0].index;
          const row  = _liD[idx];
          if (!row?._date) return;
          // Find posts published near this date (±3 days)
          const keys   = Object.keys(_posts[0] || {});
          const dateK  = keys.find(k => k.toLowerCase().includes('created') || k.toLowerCase().includes('date')) || '';
          const nearby = _posts.filter(p => {
            const d = Utils.parseDate(p[dateK]);
            return d && Math.abs(d - row._date) <= 3 * 86400000;
          });
          if (nearby.length === 1) {
            SlidePanel.showLinkedInPost(nearby[0]);
          } else if (nearby.length > 1) {
            // Show a mini list of nearby posts
            _showNearbyPosts(row._date, nearby);
          } else {
            // No posts found — show closest post
            const closestPost = _findClosestPost(row._date);
            if (closestPost) SlidePanel.showLinkedInPost(closestPost);
          }
        },
        onHover(event, elements) {
          event.native.target.style.cursor = elements.length ? 'pointer' : 'default';
        },
      },
    });

    Charts.dowHeatmap('li-heatmap', _liD, r => r._date, r => (+r[EngKey] || 0) * 100);

    if (lifD.length) {
      Charts.barChart(
        'li-fol',
        lifD.map(r => Utils.fmtDateShort(r._date)),
        [Charts.bar(lifD.map(r => Math.max(0, +r['Organic followers'] || 0)), '#10b981')]
      );
    }

    if (_posts.length) _renderTable(_posts);
  }

  /* ── Show nearby posts list in slide panel ── */
  function _showNearbyPosts(date, posts) {
    const keys   = Object.keys(posts[0] || {});
    const titleK = keys.find(k => k.toLowerCase().includes('title')) || keys[0];
    const impK   = keys.find(k => k.toLowerCase().includes('impression')) || '';
    const engK   = keys.find(k => k.toLowerCase().includes('engagement') && k.toLowerCase().includes('rate')) || '';

    const body = `
      <div class="sp-insight">
        <strong>${Utils.fmtDate(date)}</strong> · ${posts.length} post${posts.length !== 1 ? 's' : ''} published near this date
      </div>
      <div class="sp-section-label">Posts — click to view full detail</div>
      ${posts.map((p, i) => {
        const title = Utils.cleanTitle(p[titleK] || '').slice(0, 65) || 'Post ' + (i+1);
        const imp   = Utils.fmtN(+p[impK] || 0);
        const eng   = ((+p[engK] || 0) * 100).toFixed(1);
        return `
          <div class="sp-video-item" onclick="SlidePanel.showLinkedInPost(JSON.parse(decodeURIComponent('${encodeURIComponent(JSON.stringify(p))}' )))">
            <div class="sp-video-rank">${i + 1}</div>
            <div class="sp-video-info">
              <div class="sp-video-title">${title}</div>
              <div class="sp-video-stats">
                <span class="sp-stat"><strong>${imp}</strong> impressions</span>
                <span class="sp-stat"><strong>${eng}%</strong> eng. rate</span>
              </div>
            </div>
          </div>`;
      }).join('')}`;

    SlidePanel.open('var(--li)', 'LinkedIn', Utils.fmtDate(date) + ' — Posts', body);
  }

  function _findClosestPost(date) {
    if (!_posts.length || !date) return null;
    const keys  = Object.keys(_posts[0] || {});
    const dateK = keys.find(k => k.toLowerCase().includes('created') || k.toLowerCase().includes('date')) || '';
    return _posts.reduce((best, p) => {
      const d    = Utils.parseDate(p[dateK]);
      if (!d) return best;
      const diff = Math.abs(d - date);
      const bDiff= best ? Math.abs(Utils.parseDate(best[dateK]) - date) : Infinity;
      return diff < bDiff ? p : best;
    }, null);
  }

  /* ── Post table ── */
  function _renderTable(posts) {
    const el = Utils.el('li-tbl');
    if (!el || !posts.length) return;

    const sample = posts[0] || {};
    const keys   = Object.keys(sample);
    const impK   = _findKey(sample, ['impression']);
    const engK   = _findKey(sample, ['engagement','rate']);
    const titleK = keys.find(k => k.toLowerCase().includes('post title') || k.toLowerCase().includes('title')) || keys[0];
    const clkK   = _findKey(sample, ['click']);
    const likeK  = _findKey(sample, ['like']);
    const dateK  = keys.find(k => k.toLowerCase().includes('created') || k.toLowerCase().includes('date')) || '';

    const sorted = [...posts].sort((a, b) => {
      const va = +a[impK] || 0, vb = +b[impK] || 0;
      return _sort.dir * (vb - va);
    });
    const maxImp = Math.max(...sorted.map(p => +p[impK] || 0), 1);

    el.innerHTML = `
      <table>
        <thead><tr>
          <th>#</th>
          <th>Post</th>
          <th class="sortable" onclick="PanelLinkedIn.sortBy('impressions',this)">
            Impressions ${_sort.col==='impressions'?(_sort.dir>0?'↑':'↓'):''}
          </th>
          ${engK  ? `<th class="sortable" onclick="PanelLinkedIn.sortBy('eng',this)">Eng. rate ${_sort.col==='eng'?(_sort.dir>0?'↑':'↓'):''}</th>` : ''}
          ${likeK ? `<th>Likes</th>` : ''}
          ${clkK  ? `<th>Clicks</th>` : ''}
          ${dateK ? `<th>Date</th>` : ''}
        </tr></thead>
        <tbody>
          ${sorted.slice(0, 20).map((p, i) => {
            const imp   = +p[impK]  || 0;
            const eng   = (+p[engK] || 0) * 100;
            const title = Utils.cleanTitle(p[titleK] || '').slice(0, 65) || 'Untitled post';
            const eColor= eng > 10 ? 'var(--green)' : eng > 6 ? 'var(--amber)' : 'var(--muted)';
            return `
              <tr style="cursor:pointer" onclick="PanelLinkedIn.openPost(${i})">
                <td>${Utils.rankBadge(i)}</td>
                <td style="max-width:280px;font-size:12px">${title}</td>
                <td>${Charts.inlineBar(imp, maxImp, 'var(--li)')}</td>
                ${engK  ? `<td style="font-family:var(--mono);color:${eColor}">${eng.toFixed(1)}%</td>` : ''}
                ${likeK ? `<td style="font-family:var(--mono)">${+p[likeK]||0}</td>` : ''}
                ${clkK  ? `<td style="font-family:var(--mono)">${+p[clkK]||0}</td>`  : ''}
                ${dateK ? `<td style="color:var(--muted);font-size:11px">${p[dateK]||''}</td>` : ''}
              </tr>`;
          }).join('')}
        </tbody>
      </table>`;

    // Store sorted posts for openPost()
    PanelLinkedIn._sortedPosts = sorted;
  }

  function openPost(idx) {
    const post = PanelLinkedIn._sortedPosts?.[idx];
    if (post) SlidePanel.showLinkedInPost(post);
  }

  function sortBy(col, btn) {
    if (_sort.col === col) _sort.dir *= -1;
    else { _sort.col = col; _sort.dir = -1; }
    _renderTable(_posts);
  }

  function _findKey(obj, fragments, fallback = '') {
    const keys  = Object.keys(obj);
    const found = keys.find(k => {
      const lower = k.toLowerCase();
      return fragments.every(f => lower.includes(f));
    });
    return found || fallback;
  }

  return { render, sortBy, openPost, _sortedPosts: [] };

})();
/* ════════════════════════════════════════
   js/panels/youtube.js  —  YouTube tab
   Per-video charts with pagination.
   25 videos per page, shared between
   the bar chart and the table below it.
   ════════════════════════════════════════ */

const PanelYouTube = (() => {

  const PAGE_SIZE  = 25;
  let _sort        = { col: 'Views', dir: -1 };
  let _chartPage   = 0;   // current page for chart + table (0-indexed)
  let _allVids     = [];  // all videos
  let _sortedVids  = [];  // sorted by _sort, used for both chart and table
  let _chartVids   = [];  // current page slice shown in chart

  /* ── Main render ── */
  function render() {
    const el  = Utils.el('panel-youtube');
    const ytD = Filters.ytDaily();

    if (!Store.get('yt')) {
      el.innerHTML = Utils.emptyState('No YouTube file uploaded');
      return;
    }

    // All raw videos from store
    const rawVids = Filters.ytVideos();

    // For chart + table: only videos with actual views recorded
    // (35 videos in the export have NaN/0 views — YouTube showed them
    //  in suggestions but no one clicked. They have no performance data to show.)
    _allVids = rawVids.filter(v => (+v.Views || 0) > 0);

    // Reset to first page whenever the panel re-renders
    _chartPage = 0;

    // Use the accurate aggregate totals row from the file (not summing individual videos,
    // which misses subscribers/views on impression-only rows with no click-throughs)
    const ytTotals = Store.get('yt')?.totals || {};
    const totV    = ytTotals.Views    || Utils.sum(ytD.map(r => +r.Views || 0));
    const totW    = ytTotals['Watch time (hours)'] || Utils.sum(_allVids.map(v => +v['Watch time (hours)'] || 0));
    const totImp  = ytTotals.Impressions || Utils.sum(_allVids.map(v => +v.Impressions || 0));
    const totSubs = ytTotals.Subscribers || Utils.sum(_allVids.map(v => +v.Subscribers || 0));
    const avgCTR  = ytTotals['Impressions click-through rate (%)'] ||
                    Utils.avg(_allVids.filter(v => (+v['Impressions click-through rate (%)'] || 0) > 0)
                                     .map(v => +v['Impressions click-through rate (%)'] || 0));
    const shorts = _allVids.filter(v => (+v.Duration || 0) > 0 && (+v.Duration || 0) < 90);
    const longs  = _allVids.filter(v => (+v.Duration || 0) >= 90);
    const totalPages = Math.ceil(_allVids.length / PAGE_SIZE);

    el.innerHTML = `
      <div class="section-hd">
        <div class="section-title">YouTube</div>
        <div class="section-desc">Per-video performance · ${_allVids.length} videos with recorded views · Click any bar or row for full details</div>
      </div>

      <div class="kpi-grid">
        ${Utils.kpiHTML('Views (period)',    totV,                   'yt')}
        ${Utils.kpiHTML('Watch time',        totW.toFixed(0)+'h',   'yt')}
        ${Utils.kpiHTML('Total impressions', totImp,                 'am')}
        ${Utils.kpiHTML('Avg CTR',           avgCTR.toFixed(2)+'%', 'am')}
        ${Utils.kpiHTML('Subscribers',       totSubs,                'gn')}
        ${Utils.kpiHTML('Shorts / Long',     shorts.length+' / '+longs.length, 'acc')}
      </div>

      <!-- Per-video bar chart with pagination -->
      <div class="card" style="margin-bottom:16px">
        <div class="card-hd" style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">
          <div>
            <div class="card-title">Views per video</div>
            <div class="card-desc">Click any bar to open video detail</div>
          </div>
          <div id="yt-chart-page-info" style="font-size:11px;color:var(--muted);white-space:nowrap;padding-top:3px"></div>
        </div>
        <div class="legend" style="margin-bottom:10px">
          <div class="leg-item"><span class="leg-dot" style="background:var(--green)"></span>Shorts (&lt;90s)</div>
          <div class="leg-item"><span class="leg-dot" style="background:var(--yt)"></span>Long-form</div>
        </div>
        <div id="yt-chart-wrap" style="position:relative;width:100%;height:${PAGE_SIZE * 34 + 40}px">
          <canvas id="yt-per-video"></canvas>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:12px">
          <div class="chart-click-hint" style="margin-top:0">Click any bar for full video details</div>
          <div id="yt-chart-pager" style="display:flex;align-items:center;gap:8px"></div>
        </div>
      </div>

      <!-- CTR scatter + Shorts comparison -->
      <div class="row c2">
        <div class="card">
          <div class="card-hd">
            <div class="card-title">Shorts vs Long-form</div>
            <div class="card-desc">Average views, CTR, and watch time</div>
          </div>
          <div class="legend">
            <div class="leg-item"><span class="leg-dot" style="background:var(--green)"></span>Shorts</div>
            <div class="leg-item"><span class="leg-dot" style="background:var(--accent)"></span>Long-form</div>
          </div>
          <div class="chart-wrap" style="height:180px"><canvas id="yt-type"></canvas></div>
        </div>
        <div class="card">
          <div class="card-hd">
            <div class="card-title">Impressions vs CTR</div>
            <div class="card-desc">Click any dot for full video details</div>
          </div>
          <div class="legend">
            <div class="leg-item"><span class="leg-dot" style="background:var(--green)"></span>Shorts</div>
            <div class="leg-item"><span class="leg-dot" style="background:var(--accent)"></span>Long-form</div>
          </div>
          <div class="chart-wrap" style="height:180px"><canvas id="yt-scatter"></canvas></div>
        </div>
      </div>

      <!-- Daily aggregate sparkline -->
      ${ytD.length ? `
      <div class="card" style="margin-bottom:16px">
        <div class="card-hd">
          <div class="card-title">Daily views (aggregate)</div>
          <div class="card-desc">Total views across all videos per day · Click for videos published near that date</div>
        </div>
        <div class="chart-wrap" style="height:140px"><canvas id="yt-daily"></canvas></div>
        <div class="chart-click-hint">Click any point to see videos published around that date</div>
      </div>` : ''}

      <!-- Video table with its own pagination -->
      <div class="card">
        <div class="card-hd" style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">
          <div>
            <div class="card-title">All videos</div>
            <div class="card-desc">Click any row for full detail · Click headers to sort</div>
          </div>
          <div id="yt-tbl-page-info" style="font-size:11px;color:var(--muted);white-space:nowrap;padding-top:3px"></div>
        </div>
        <div class="tbl-wrap" id="yt-tbl"></div>
        <div id="yt-tbl-pager" style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:16px;padding-top:14px;border-top:1px solid var(--border)"></div>
      </div>`;

    // Compute initial sorted order and draw everything
    _rebuildSorted();
    _drawTypeChart(shorts, longs);
    _drawScatter(shorts, longs);
    if (ytD.length) _drawDailyChart(ytD);
  }

  /* ── Rebuild sorted list and refresh chart + table for current page ── */
  function _rebuildSorted() {
    // dir: -1 = descending (highest first), dir: 1 = ascending
    // For descending: we want b - a (largest b first)
    // So: result = dir * (va - vb)  →  -1*(va-vb) = vb-va ✓ descending
    _sortedVids = [..._allVids].sort((a, b) => {
      const va = +a[_sort.col] || 0;
      const vb = +b[_sort.col] || 0;
      return _sort.dir * (va - vb);
    });
    const totalPages = Math.ceil(_sortedVids.length / PAGE_SIZE);
    if (_chartPage >= totalPages) _chartPage = Math.max(0, totalPages - 1);
    _refreshPage();
  }

  /* ── Refresh just the current page (chart + table + pager controls) ── */
  function _refreshPage() {
    const totalPages = Math.ceil(_sortedVids.length / PAGE_SIZE);
    const start      = _chartPage * PAGE_SIZE;
    const pageVids   = _sortedVids.slice(start, start + PAGE_SIZE);
    _chartVids       = pageVids;

    _drawPerVideoChart(pageVids, start);
    _renderTable(pageVids, start);
    _renderPager('yt-chart-pager', totalPages);
    _renderPager('yt-tbl-pager',   totalPages);
    _renderPageInfo('yt-chart-page-info', start, pageVids.length, _sortedVids.length);
    _renderPageInfo('yt-tbl-page-info',   start, pageVids.length, _sortedVids.length);
  }

  /* ── Page info label ── */
  function _renderPageInfo(elId, start, count, total) {
    const el = Utils.el(elId);
    if (el) el.textContent = `${start + 1}–${start + count} of ${total} videos`;
  }

  /* ── Pager controls ── */
  function _renderPager(elId, totalPages) {
    const el = Utils.el(elId);
    if (!el) return;

    if (totalPages <= 1) { el.innerHTML = ''; return; }

    const current = _chartPage;

    // Build page number buttons — show at most 7 slots with ellipsis
    const pages = _buildPageSlots(current, totalPages);

    el.innerHTML = `
      <button class="yt-page-btn" onclick="PanelYouTube.goPage(${current - 1})"
              ${current === 0 ? 'disabled' : ''}>← Prev</button>
      ${pages.map(p =>
        p === '…'
          ? `<span style="color:var(--muted);font-size:12px;padding:0 4px">…</span>`
          : `<button class="yt-page-btn ${p === current ? 'active' : ''}"
                     onclick="PanelYouTube.goPage(${p})">${p + 1}</button>`
      ).join('')}
      <button class="yt-page-btn" onclick="PanelYouTube.goPage(${current + 1})"
              ${current >= totalPages - 1 ? 'disabled' : ''}>Next →</button>`;
  }

  /* ── Build page number slots with ellipsis condensing ── */
  function _buildPageSlots(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i);
    const slots = new Set([0, total - 1, current]);
    for (let i = current - 1; i <= current + 1; i++) {
      if (i >= 0 && i < total) slots.add(i);
    }
    const sorted = [...slots].sort((a, b) => a - b);
    const result = [];
    let prev = -1;
    for (const p of sorted) {
      if (prev !== -1 && p > prev + 1) result.push('…');
      result.push(p);
      prev = p;
    }
    return result;
  }

  /* ── Public: go to page n ── */
  function goPage(n) {
    const totalPages = Math.ceil(_sortedVids.length / PAGE_SIZE);
    if (n < 0 || n >= totalPages) return;
    _chartPage = n;
    _refreshPage();
    // Scroll back up to chart
    const card = Utils.el('yt-per-video')?.closest('.card');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ── Per-video horizontal bar chart (current page) ── */
  function _drawPerVideoChart(pageVids, startIdx) {
    // Use the global max across ALL sorted videos so scale is consistent across pages
    const globalMax = Math.max(..._sortedVids.map(v => +v.Views || 0), 1);

    const labels = pageVids.map(v => {
      const t = String(v['Video title'] || '');
      return t.length > 42 ? t.slice(0, 42) + '…' : t;
    });

    const colors = pageVids.map(v => {
      const isS = (+v.Duration || 0) > 0 && (+v.Duration || 0) < 90;
      return isS ? 'rgba(16,185,129,0.75)' : 'rgba(255,68,68,0.72)';
    });

    const hoverColors = pageVids.map(v => {
      const isS = (+v.Duration || 0) > 0 && (+v.Duration || 0) < 90;
      return isS ? 'rgba(16,185,129,1)' : 'rgba(255,68,68,1)';
    });

    Charts.make('yt-per-video', {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Views',
          data: pageVids.map(v => +v.Views || 0),
          backgroundColor: colors,
          hoverBackgroundColor: hoverColors,
          borderRadius: 3,
        }],
      },
      options: {
        ...Charts.DEFAULTS,
        indexAxis: 'y',
        plugins: {
          ...Charts.DEFAULTS.plugins,
          tooltip: {
            ...Charts.DEFAULTS.plugins.tooltip,
            callbacks: {
              title: items => {
                const v = _chartVids[items[0].dataIndex];
                return v ? String(v['Video title'] || '').slice(0, 58) : '';
              },
              label: items => {
                const v = _chartVids[items.dataIndex];
                if (!v) return '';
                const isS = (+v.Duration || 0) > 0 && (+v.Duration || 0) < 90;
                return [
                  `Views: ${Utils.fmtN(+v.Views || 0)}`,
                  `CTR: ${(+v['Impressions click-through rate (%)'] || 0).toFixed(2)}%`,
                  `Watch: ${(+v['Watch time (hours)'] || 0).toFixed(2)}h`,
                  `Type: ${isS ? 'Short' : 'Long-form'}`,
                ];
              },
            },
          },
        },
        scales: {
          // Lock x-axis max to global max — prevents rescaling between pages
          x: { ...Charts.DEFAULTS.scales.x, min: 0, max: globalMax, },
          y: { ...Charts.DEFAULTS.scales.y, ticks: { color: '#64748b', font: { size: 10 } } },
        },
        onClick(event, elements) {
          if (!elements.length) return;
          const vid = _chartVids[elements[0].index];
          if (vid) SlidePanel.showYouTubeVideo(vid);
        },
        onHover(event, elements) {
          event.native.target.style.cursor = elements.length ? 'pointer' : 'default';
        },
      },
    });
  }

  /* ── Shorts vs Long-form comparison bars ── */
  function _drawTypeChart(shorts, longs) {
    const sV   = Utils.avg(shorts.map(v => +v.Views || 0));
    const lV   = Utils.avg(longs.map(v => +v.Views || 0));
    const sCTR = Utils.avg(shorts.filter(v => +v['Impressions click-through rate (%)'] > 0).map(v => +v['Impressions click-through rate (%)']));
    const lCTR = Utils.avg(longs.filter(v => +v['Impressions click-through rate (%)'] > 0).map(v => +v['Impressions click-through rate (%)']));
    const sW   = Utils.avg(shorts.map(v => (+v['Watch time (hours)'] || 0) * 60));
    const lW   = Utils.avg(longs.map(v => (+v['Watch time (hours)'] || 0) * 60));

    Charts.make('yt-type', {
      type: 'bar',
      data: {
        labels: ['Avg views', 'Avg CTR %', 'Avg watch (min)'],
        datasets: [
          { label: 'Shorts',    data: [+sV.toFixed(0), +sCTR.toFixed(2), +sW.toFixed(1)], backgroundColor: 'rgba(16,185,129,0.72)', borderRadius: 4 },
          { label: 'Long-form', data: [+lV.toFixed(0), +lCTR.toFixed(2), +lW.toFixed(1)], backgroundColor: 'rgba(99,102,241,0.72)', borderRadius: 4 },
        ],
      },
      options: { ...Charts.DEFAULTS, plugins: { ...Charts.DEFAULTS.plugins, legend: { display: false } } },
    });
  }

  /* ── CTR vs Impressions scatter — all videos, clickable ── */
  function _drawScatter(shorts, longs) {
    Charts.make('yt-scatter', {
      type: 'scatter',
      data: {
        datasets: [
          {
            label: 'Shorts',
            data: shorts.map(v => ({ x: +v.Impressions || 0, y: +v['Impressions click-through rate (%)'] || 0, _vid: v })),
            backgroundColor: 'rgba(16,185,129,0.72)',
            pointRadius: 6,
            pointHoverRadius: 9,
          },
          {
            label: 'Long-form',
            data: longs.map(v => ({ x: +v.Impressions || 0, y: +v['Impressions click-through rate (%)'] || 0, _vid: v })),
            backgroundColor: 'rgba(99,102,241,0.72)',
            pointRadius: 6,
            pointHoverRadius: 9,
          },
        ],
      },
      options: {
        ...Charts.DEFAULTS,
        plugins: {
          ...Charts.DEFAULTS.plugins,
          legend: { display: false },
          tooltip: {
            ...Charts.DEFAULTS.plugins.tooltip,
            callbacks: {
              label: c => {
                const v = c.raw._vid;
                if (!v) return '';
                return [
                  String(v['Video title'] || '').slice(0, 40),
                  `imp: ${Utils.fmtN(c.raw.x)} · ctr: ${c.raw.y.toFixed(2)}%`,
                ];
              },
            },
          },
        },
        scales: {
          x: { ...Charts.DEFAULTS.scales.x, title: { display: true, text: 'Impressions', color: '#64748b', font: { size: 10 } } },
          y: { ...Charts.DEFAULTS.scales.y, title: { display: true, text: 'CTR %', color: '#64748b', font: { size: 10 } }, ticks: { ...Charts.DEFAULTS.scales.y.ticks, callback: v => v + '%' } },
        },
        onClick(event, elements) {
          if (!elements.length) return;
          const vid = elements[0].element.$context?.raw?._vid;
          if (vid) SlidePanel.showYouTubeVideo(vid);
        },
        onHover(event, elements) {
          event.native.target.style.cursor = elements.length ? 'pointer' : 'default';
        },
      },
    });
  }

  /* ── Daily aggregate sparkline ── */
  function _drawDailyChart(ytD) {
    Charts.make('yt-daily', {
      type: 'line',
      data: {
        labels: ytD.map(r => Utils.fmtDateShort(r._date)),
        datasets: [{
          ...Charts.line(ytD.map(r => +r.Views || 0), '#ff4444'),
          pointRadius: 4,
          pointHoverRadius: 7,
          pointBackgroundColor: '#ff4444',
          pointHoverBackgroundColor: '#fff',
          pointHoverBorderColor: '#ff4444',
          pointHoverBorderWidth: 2,
        }],
      },
      options: {
        ...Charts.DEFAULTS,
        onClick(event, elements) {
          if (!elements.length) return;
          const date = ytD[elements[0].index]?._date;
          if (!date) return;
          const nearby = _allVids.filter(v => {
            const d = Utils.parseDate(v['Video publish time']);
            return d && Math.abs(d - date) <= 3 * 86400000;
          });
          if (nearby.length === 1) SlidePanel.showYouTubeVideo(nearby[0]);
          else if (nearby.length > 1) SlidePanel.showYouTubeDay(date, nearby);
          else {
            const top = [..._allVids].sort((a, b) => (+b.Views || 0) - (+a.Views || 0))[0];
            if (top) SlidePanel.showYouTubeVideo(top);
          }
        },
        onHover(event, elements) {
          event.native.target.style.cursor = elements.length ? 'pointer' : 'default';
        },
      },
    });
  }

  /* ── Table for current page ── */
  function _renderTable(pageVids, startIdx) {
    const el = Utils.el('yt-tbl');
    if (!el) return;

    const maxV = Math.max(..._sortedVids.map(v => +v.Views || 0), 1);  // use global max

    const sh = (col, label) =>
      `<th class="sortable" onclick="PanelYouTube.sortBy('${col}')">
        ${label} ${_sort.col === col ? (_sort.dir > 0 ? '↑' : '↓') : ''}
       </th>`;

    el.innerHTML = `
      <table>
        <thead><tr>
          <th>#</th><th>Title</th><th>Type</th>
          ${sh('Views','Views')}
          ${sh('Watch time (hours)','Watch time')}
          ${sh('Impressions click-through rate (%)','CTR')}
          ${sh('Impressions','Impressions')}
          ${sh('Subscribers','Subs')}
        </tr></thead>
        <tbody>
          ${pageVids.map((v, i) => {
            const globalIdx = startIdx + i;
            const views  = +v.Views || 0;
            const ctr    = +v['Impressions click-through rate (%)'] || 0;
            const watch  = +v['Watch time (hours)'] || 0;
            const dur    = +v.Duration || 0;
            const isS    = dur > 0 && dur < 90;
            const title  = String(v['Video title'] || '').slice(0, 55);
            const cColor = ctr > 4 ? 'var(--green)' : ctr > 2 ? 'var(--amber)' : 'var(--muted)';
            return `
              <tr style="cursor:pointer" onclick="PanelYouTube.openVideo(${globalIdx})">
                <td>${Utils.rankBadge(globalIdx)}</td>
                <td style="max-width:260px;font-size:12px">${title}</td>
                <td><span class="pill ${isS ? 'pill-short' : 'pill-long'}">${isS ? 'Short' : 'Long-form'}</span></td>
                <td>${Charts.inlineBar(views, maxV, 'var(--yt)')}</td>
                <td style="font-family:var(--mono);font-size:11px">${watch.toFixed(2)}h</td>
                <td style="font-family:var(--mono);color:${cColor}">${ctr.toFixed(2)}%</td>
                <td style="font-family:var(--mono)">${Utils.fmtN(+v.Impressions || 0)}</td>
                <td style="font-family:var(--mono);color:var(--green)">+${+v.Subscribers || 0}</td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>`;
  }

  /* ── Public: open slide panel for a video by global sorted index ── */
  function openVideo(globalIdx) {
    const vid = _sortedVids[globalIdx];
    if (vid) SlidePanel.showYouTubeVideo(vid);
  }

  /* ── Public: sort by column (resets to page 0) ── */
  function sortBy(col) {
    if (_sort.col === col) _sort.dir *= -1;
    else { _sort.col = col; _sort.dir = -1; }
    _chartPage = 0;
    _rebuildSorted();
  }

  return { render, sortBy, goPage, openVideo };

})();
/* ════════════════════════════════════════
   js/panels/combined.js
   Cross-platform paper matching & viz
   ════════════════════════════════════════ */

const PanelCombined = (() => {

  function render() {
    const el = Utils.el('panel-combined');
    const av = Store.available();

    if (!av.tw && !av.li && !av.yt) {
      el.innerHTML = Utils.emptyState(
        'Upload at least one platform file',
        'Data from Twitter, LinkedIn, and YouTube will be matched by paper name.'
      );
      return;
    }

    const papers = _buildPaperGroups();
    const sorted = [...papers].sort((a, b) => b.totalEng - a.totalEng);
    const top20  = sorted.slice(0, 20);

    const totImp = Utils.sum(papers.map(p => p.totalImp));
    const totEng = Utils.sum(papers.map(p => p.totalEng));
    const totTW  = Utils.sum(papers.map(p => p.twEng));
    const totLI  = Utils.sum(papers.map(p => p.liEng));
    const totYT  = Utils.sum(papers.map(p => p.ytViews));

    el.innerHTML = `
      <div class="section-hd">
        <div class="section-title">Combined platform</div>
        <div class="section-desc">
          Papers matched across Twitter, LinkedIn, and YouTube by name · keyword similarity used as fallback
        </div>
      </div>

      <div class="kpi-grid">
        ${Utils.kpiHTML('Papers tracked',        papers.length, 'cb')}
        ${Utils.kpiHTML('Combined impressions',  totImp,        'cb')}
        ${Utils.kpiHTML('Combined engagements',  totEng,        'cb')}
        ${Utils.kpiHTML('Best paper reach',      sorted[0]?.name.slice(0,24)+'…' || '—', 'gn')}
      </div>

      <!-- Stacked bar -->
      <div class="card" style="margin-bottom:16px">
        <div class="card-hd">
          <div class="card-title">Engagement by paper — all platforms stacked</div>
          <div class="card-desc">Top 20 papers · Twitter engagements + LinkedIn engagements + YouTube views</div>
        </div>
        <div class="legend">
          <div class="leg-item"><span class="leg-dot" style="background:var(--tw)"></span>Twitter</div>
          <div class="leg-item"><span class="leg-dot" style="background:var(--li)"></span>LinkedIn</div>
          <div class="leg-item"><span class="leg-dot" style="background:var(--yt)"></span>YouTube</div>
        </div>
        <div class="chart-wrap" style="height:${top20.length * 36 + 60}px">
          <canvas id="cb-bar"></canvas>
        </div>
      </div>

      <div class="row c2">
        <!-- Platform contribution donut -->
        <div class="card">
          <div class="card-hd">
            <div class="card-title">Platform engagement share</div>
            <div class="card-desc">Proportion of total cross-platform engagement</div>
          </div>
          <div class="donut-row" style="margin-top:14px">
            <div style="width:130px;height:130px;flex-shrink:0"><canvas id="cb-donut"></canvas></div>
            <div class="donut-labels" id="cb-donut-lbl"></div>
          </div>
        </div>

        <!-- Top papers by impressions bar -->
        <div class="card">
          <div class="card-hd">
            <div class="card-title">Top papers by combined impressions</div>
            <div class="card-desc">Twitter + LinkedIn impressions combined</div>
          </div>
          <div id="cb-imp-bars"></div>
        </div>
      </div>

      <!-- Day-of-week heatmap (Twitter + LinkedIn) -->
      ${(av.tw && av.li) ? `
      <div class="card" style="margin-bottom:16px">
        <div class="card-hd">
          <div class="card-title">Day-of-week performance — Twitter vs LinkedIn</div>
          <div class="card-desc">Average daily impressions (TW) and engagement rate (LI) by weekday</div>
        </div>
        <div id="cb-heatmap"></div>
      </div>` : ''}

      <!-- Full paper table -->
      <div class="card">
        <div class="card-hd">
          <div class="card-title">Full paper performance table</div>
          <div class="card-desc">Sorted by total cross-platform engagement · papers on multiple platforms highlighted</div>
        </div>
        <div class="tbl-wrap" id="cb-tbl"></div>
      </div>`;

    // ── Stacked horizontal bar ──
    Charts.make('cb-bar', {
      type: 'bar',
      data: {
        labels: top20.map(p => p.name.length > 38 ? p.name.slice(0, 38) + '…' : p.name),
        datasets: [
          { label: 'Twitter',  data: top20.map(p => p.twEng),    backgroundColor: 'rgba(29,155,240,0.75)',  borderRadius: 2 },
          { label: 'LinkedIn', data: top20.map(p => p.liEng),    backgroundColor: 'rgba(10,102,194,0.75)' },
          { label: 'YouTube',  data: top20.map(p => p.ytViews),  backgroundColor: 'rgba(255,68,68,0.72)' },
        ],
      },
      options: {
        ...Charts.DEFAULTS,
        indexAxis: 'y',
        plugins: { ...Charts.DEFAULTS.plugins, legend: { display: false } },
        scales: {
          x: { ...Charts.DEFAULTS.scales.x, stacked: true },
          y: { ...Charts.DEFAULTS.scales.y, stacked: true, ticks: { color: '#64748b', font: { size: 10 } } },
        },
      },
    });

    // ── Donut ──
    Charts.donut(
      'cb-donut',
      ['Twitter', 'LinkedIn', 'YouTube'],
      [totTW, totLI, totYT],
      ['#1d9bf0', '#0a66c2', '#ff4444'],
      'cb-donut-lbl'
    );

    // ── Impressions bar rows ──
    Charts.barRows('cb-imp-bars',
      sorted.slice(0, 10).map(p => ({ label: p.name.slice(0, 30), value: p.totalImp })),
      'var(--combined)'
    );

    // ── Cross-platform heatmap ──
    if (av.tw && av.li) {
      Charts.crossPlatformHeatmap('cb-heatmap', Filters.tw(), Filters.liMetrics());
    }

    // ── Full table ──
    _renderTable(sorted);
  }

  /* ── Paper table ── */
  function _renderTable(papers) {
    const el = Utils.el('cb-tbl');
    if (!el) return;

    el.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Paper / Topic</th>
            <th>Platforms</th>
            <th>Total impressions</th>
            <th>Total engagement</th>
            <th>Twitter</th>
            <th>LinkedIn</th>
            <th>YT views</th>
          </tr>
        </thead>
        <tbody>
          ${papers.slice(0, 30).map((p, i) => {
            const isMulti = p.platforms.length > 1;
            return `
              <tr style="${isMulti ? 'background:rgba(167,139,250,0.04)' : ''}">
                <td>${Utils.rankBadge(i)}</td>
                <td style="max-width:280px;font-size:12px;font-weight:${isMulti ? 500 : 400}">${p.name}</td>
                <td>
                  ${p.platforms.map(pl =>
                    `<span class="pill pill-${pl}" style="margin-right:3px">${pl.toUpperCase()}</span>`
                  ).join('')}
                </td>
                <td style="font-family:var(--mono)">${Utils.fmtN(p.totalImp)}</td>
                <td style="font-family:var(--mono);color:var(--green)">${Utils.fmtN(p.totalEng)}</td>
                <td style="font-family:var(--mono);color:var(--tw)">${Utils.fmtN(p.twEng)}</td>
                <td style="font-family:var(--mono);color:var(--li)">${Utils.fmtN(p.liEng)}</td>
                <td style="font-family:var(--mono);color:var(--yt)">${Utils.fmtN(p.ytViews)}</td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>`;
  }

  /* ════════════════════════════════════════
     PAPER MATCHING ENGINE
     Priority: exact name match → keyword overlap
     ════════════════════════════════════════ */

  function _buildPaperGroups() {
    const papers = {};   // key → paper object

    /* ── LinkedIn posts (most structured source) ── */
    const liContent = Store.get('li_content');
    if (liContent?.posts) {
      const pSample = liContent.posts[0] || {};
      const pKeys   = Object.keys(pSample);
      const titleK  = pKeys.find(k => k.toLowerCase().includes('post title')
                                      || k.toLowerCase().includes('title')) || pKeys[0];
      const impK    = pKeys.find(k => k.toLowerCase().includes('impression')) || '';
      const engK    = pKeys.find(k => k.toLowerCase().includes('engagement')
                                      && k.toLowerCase().includes('rate')) || '';

      liContent.posts.forEach(p => {
        const rawTitle = Utils.cleanTitle(p[titleK] || '');
        if (!rawTitle) return;
        const imp = +p[impK] || 0;
        const engR= +p[engK] || 0;
        const eng = engR <= 1 ? imp * engR : imp * (engR / 100);  // handle % vs decimal

        _upsert(papers, rawTitle, 'li', imp, eng, 0);
      });
    }

    /* ── YouTube videos ── */
    const yt = Store.get('yt');
    if (yt?.videos) {
      yt.videos.forEach(v => {
        const rawTitle = Utils.cleanTitle(v['Video title'] || '');
        if (!rawTitle) return;
        const views  = +v.Views || 0;
        const imp    = +v.Impressions || 0;
        const matched = _findMatch(rawTitle, papers);

        if (matched) {
          // Attach to existing paper
          const p = papers[matched];
          if (!p.platforms.includes('yt')) p.platforms.push('yt');
          p.ytViews  += views;
          p.totalEng += views;
          p.totalImp += imp;
        } else {
          _upsert(papers, rawTitle, 'yt', imp, views, views);
        }
      });
    }

    return Object.values(papers);
  }

  function _upsert(papers, rawName, platform, imp, eng, ytViews) {
    const key = Utils.normTitle(rawName);
    if (!papers[key]) {
      papers[key] = {
        name: rawName,
        platforms: [],
        twEng: 0, liEng: 0, ytViews: 0,
        totalImp: 0, totalEng: 0,
      };
    }
    const p = papers[key];
    if (!p.platforms.includes(platform)) p.platforms.push(platform);
    p.totalImp += imp  || 0;
    p.totalEng += eng  || 0;
    if (platform === 'tw') p.twEng   += eng     || 0;
    if (platform === 'li') p.liEng   += eng     || 0;
    if (platform === 'yt') p.ytViews += ytViews || 0;
  }

  function _findMatch(rawTitle, papers) {
    const normNew  = Utils.normTitle(rawTitle);
    const wordsNew = normNew.split(' ').filter(w => w.length > 3);

    // Exact key match first
    if (papers[normNew]) return normNew;

    // Keyword overlap
    let bestKey   = null;
    let bestScore = 0;

    Object.keys(papers).forEach(key => {
      const keyWords = key.split(' ').filter(w => w.length > 3);
      const common   = wordsNew.filter(w => keyWords.includes(w)).length;
      const score    = common / Math.max(wordsNew.length, keyWords.length, 1);
      if (score > 0.40 && score > bestScore) {
        bestScore = score;
        bestKey   = key;
      }
    });

    return bestKey;
  }

  return { render };

})();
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