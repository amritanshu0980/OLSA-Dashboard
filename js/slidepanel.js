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
