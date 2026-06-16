/* ════════════════════════════════════════
   js/panels/youtube.js  —  YouTube tab
   Per-video charts (not per day).
   Click chart bar or table row →
   slide panel shows full video detail.
   ════════════════════════════════════════ */

const PanelYouTube = (() => {

  let _sort     = { col: 'Views', dir: -1 };
  let _allVids  = [];   // all videos (for slide panel lookups)
  let _chartVids= [];   // videos shown in main chart (sorted)

  function render() {
    const el   = Utils.el('panel-youtube');
    _allVids   = Filters.ytVideos();
    const ytD  = Filters.ytDaily();

    if (!Store.get('yt')) {
      el.innerHTML = Utils.emptyState('No YouTube file uploaded');
      return;
    }

    const totV    = Utils.sum(ytD.map(r => +r.Views || 0));
    const totW    = Utils.sum(_allVids.map(v => +v['Watch time (hours)'] || 0));
    const totImp  = Utils.sum(_allVids.map(v => +v.Impressions || 0));
    const totSubs = Utils.sum(_allVids.map(v => +v.Subscribers || 0));
    const avgCTR  = Utils.avg(
      _allVids.filter(v => (+v['Impressions click-through rate (%)'] || 0) > 0)
              .map(v => +v['Impressions click-through rate (%)'] || 0)
    );

    const shorts = _allVids.filter(v => (+v.Duration || 0) > 0 && (+v.Duration || 0) < 90);
    const longs  = _allVids.filter(v => (+v.Duration || 0) >= 90);

    el.innerHTML = `
      <div class="section-hd">
        <div class="section-title">YouTube</div>
        <div class="section-desc">Per-video performance · Click any bar or table row for full video details</div>
      </div>

      <div class="kpi-grid">
        ${Utils.kpiHTML('Views (period)',    totV,                   'yt')}
        ${Utils.kpiHTML('Watch time',        totW.toFixed(0)+'h',   'yt')}
        ${Utils.kpiHTML('Total impressions', totImp,                 'am')}
        ${Utils.kpiHTML('Avg CTR',           avgCTR.toFixed(2)+'%', 'am')}
        ${Utils.kpiHTML('Subscribers',       totSubs,                'gn')}
        ${Utils.kpiHTML('Shorts / Long',     shorts.length+' / '+longs.length, 'acc')}
      </div>

      <!-- Per-video views bar chart — main chart -->
      <div class="card" style="margin-bottom:16px">
        <div class="card-hd">
          <div class="card-title">Views per video — top 25</div>
          <div class="card-desc">Sorted by views · Click any bar to open video detail</div>
        </div>
        <div class="legend">
          <div class="leg-item"><span class="leg-dot" style="background:var(--green)"></span>Shorts (&lt;90s)</div>
          <div class="leg-item"><span class="leg-dot" style="background:var(--yt)"></span>Long-form</div>
        </div>
        <div class="chart-wrap" style="height:${Math.min(_allVids.length, 25) * 34 + 60}px">
          <canvas id="yt-per-video"></canvas>
        </div>
        <div class="chart-click-hint">Click any bar to see full video details, metrics, and performance vs average</div>
      </div>

      <!-- CTR bubble + Shorts comparison -->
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

      <!-- Daily totals sparkline -->
      ${ytD.length ? `
      <div class="card" style="margin-bottom:16px">
        <div class="card-hd">
          <div class="card-title">Daily views (aggregate)</div>
          <div class="card-desc">Total views across all videos per day · Click for videos published near that date</div>
        </div>
        <div class="chart-wrap" style="height:140px"><canvas id="yt-daily"></canvas></div>
        <div class="chart-click-hint">Click any point to see videos published around that date</div>
      </div>` : ''}

      <!-- Full table -->
      <div class="card">
        <div class="card-hd">
          <div class="card-title">All videos</div>
          <div class="card-desc">Click any row for full detail · Click headers to sort</div>
        </div>
        <div class="tbl-wrap" id="yt-tbl"></div>
      </div>`;

    _drawPerVideoChart(_allVids);
    _drawTypeChart(shorts, longs);
    _drawScatter(shorts, longs);

    if (ytD.length) _drawDailyChart(ytD);

    _renderTable(_allVids);
  }

  /* ── Per-video horizontal bar chart ── */
  function _drawPerVideoChart(vids) {
    const sorted = [...vids].sort((a, b) => (+b.Views || 0) - (+a.Views || 0)).slice(0, 25);
    _chartVids   = sorted;

    const labels = sorted.map(v => {
      const t = String(v['Video title'] || '');
      return t.length > 40 ? t.slice(0, 40) + '…' : t;
    });

    const colors = sorted.map(v => {
      const dur = +v.Duration || 0;
      const isShort = dur > 0 && dur < 90;
      return isShort ? 'rgba(16,185,129,0.75)' : 'rgba(255,68,68,0.72)';
    });

    const hoverColors = sorted.map(v => {
      const dur = +v.Duration || 0;
      return (dur > 0 && dur < 90) ? 'rgba(16,185,129,1)' : 'rgba(255,68,68,1)';
    });

    Charts.make('yt-per-video', {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Views',
          data: sorted.map(v => +v.Views || 0),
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
                return v ? String(v['Video title'] || '').slice(0, 55) : '';
              },
              label: items => {
                const v = _chartVids[items.dataIndex];
                if (!v) return '';
                const dur  = +v.Duration || 0;
                const type = (dur > 0 && dur < 90) ? 'Short' : 'Long-form';
                return [
                  `Views: ${Utils.fmtN(+v.Views || 0)}`,
                  `CTR: ${(+v['Impressions click-through rate (%)'] || 0).toFixed(2)}%`,
                  `Watch: ${(+v['Watch time (hours)'] || 0).toFixed(2)}h`,
                  `Type: ${type}`,
                ];
              },
            },
          },
        },
        scales: {
          x: { ...Charts.DEFAULTS.scales.x },
          y: {
            ...Charts.DEFAULTS.scales.y,
            ticks: { color: '#64748b', font: { size: 10 } },
          },
        },
        onClick(event, elements) {
          if (!elements.length) return;
          const idx = elements[0].index;
          const vid = _chartVids[idx];
          if (vid) SlidePanel.showYouTubeVideo(vid);
        },
        onHover(event, elements) {
          event.native.target.style.cursor = elements.length ? 'pointer' : 'default';
        },
      },
    });
  }

  /* ── Shorts vs Long-form grouped bar ── */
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

  /* ── CTR vs Impressions scatter — clickable ── */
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
          const el  = elements[0];
          const vid = el.element.$context?.raw?._vid;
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
          const idx  = elements[0].index;
          const date = ytD[idx]?._date;
          if (!date) return;
          // Find videos published ±3 days from this date
          const nearby = _allVids.filter(v => {
            const d = Utils.parseDate(v['Video publish time']);
            return d && Math.abs(d - date) <= 3 * 86400000;
          });
          if (nearby.length === 1) {
            SlidePanel.showYouTubeVideo(nearby[0]);
          } else if (nearby.length > 1) {
            SlidePanel.showYouTubeDay(date, nearby);
          } else {
            // No nearby — show top video by views in the dataset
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

  /* ── Full video table ── */
  function _renderTable(vids) {
    const el = Utils.el('yt-tbl');
    if (!el) return;

    const sorted = [...vids].sort((a, b) => _sort.dir * ((+b[_sort.col] || 0) - (+a[_sort.col] || 0)));
    PanelYouTube._sortedVids = sorted;

    const maxV = Math.max(...sorted.map(v => +v.Views || 0), 1);

    const sh = (col, label) =>
      `<th class="sortable" onclick="PanelYouTube.sortBy('${col}',this)">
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
          ${sorted.slice(0, 25).map((v, i) => {
            const views  = +v.Views || 0;
            const ctr    = +v['Impressions click-through rate (%)'] || 0;
            const watch  = +v['Watch time (hours)'] || 0;
            const dur    = +v.Duration || 0;
            const isS    = dur > 0 && dur < 90;
            const title  = String(v['Video title'] || '').slice(0, 55);
            const cColor = ctr > 4 ? 'var(--green)' : ctr > 2 ? 'var(--amber)' : 'var(--muted)';
            return `
              <tr style="cursor:pointer" onclick="PanelYouTube.openVideo(${i})">
                <td>${Utils.rankBadge(i)}</td>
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

  function openVideo(idx) {
    const vid = PanelYouTube._sortedVids?.[idx];
    if (vid) SlidePanel.showYouTubeVideo(vid);
  }

  function sortBy(col) {
    if (_sort.col === col) _sort.dir *= -1;
    else { _sort.col = col; _sort.dir = -1; }
    _renderTable(_allVids);
  }

  return { render, sortBy, openVideo, _sortedVids: [] };

})();
