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
