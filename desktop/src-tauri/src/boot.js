// Vexyline desktop (round 117): runs before the app in the main window, on every load.
(function () {
  window.__VEXY_DESKTOP__ = { version: '__VEXY_VERSION__', os: '__VEXY_OS__' };
  var invoke = function (cmd, args) {
    var t = window.__TAURI__ || window.__TAURI_INTERNALS__;
    var f = t && (t.core ? t.core.invoke : t.invoke);
    return f ? f(cmd, args) : Promise.reject(new Error('no bridge'));
  };
  var external = function (href) {
    try {
      var u = new URL(href, location.href);
      if (u.protocol === 'mailto:' || u.protocol === 'tel:') return u.href;
      if ((u.protocol === 'http:' || u.protocol === 'https:') && u.host !== location.host) return u.href;
    } catch (e) { /* not an address */ }
    return null;
  };
  // A web address opens in the system browser, never inside the app (window.open, target=_blank).
  var open = window.open;
  window.open = function (url) {
    var ext = url != null && external(String(url));
    if (ext) { invoke('plugin:opener|open_url', { url: ext }).catch(function () {}); return null; }
    return open.apply(window, arguments);
  };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || a.hasAttribute('download') || e.defaultPrevented) return;
    var ext = external(a.getAttribute('href'));
    if (!ext) return;
    e.preventDefault();
    invoke('plugin:opener|open_url', { url: ext }).catch(function () {});
  }, true);
})();
