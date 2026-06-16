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
