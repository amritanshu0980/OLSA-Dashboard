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
