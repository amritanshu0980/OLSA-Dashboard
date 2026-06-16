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
