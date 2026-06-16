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