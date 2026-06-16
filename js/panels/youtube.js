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