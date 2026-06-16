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
