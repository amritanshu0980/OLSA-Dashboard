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