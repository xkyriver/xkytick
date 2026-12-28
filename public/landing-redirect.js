// Runs before the landing page renders. It sends on whoever wanted the app or
// the other language:
//   - an address of the app (/#/start?code=…, from an older code or alert) and
//     the app opened from its icon without a session go to /app/;
//   - at "/", a device in Portuguese goes to "/pt/", unless it chose English
//     (same "xkytick.lang" key as the app). "/pt/" never changes by language, so
//     a shared "/pt/" link stays in Portuguese.
;(function () {
  try {
    var installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
    if (/^#\//.test(location.hash) || installed) return location.replace('/app/' + location.hash)
    if (location.pathname !== '/') return
    var lang = null
    try {
      lang = localStorage.getItem('xkytick.lang')
    } catch (e) {
      // no storage: only the browser's language counts
    }
    if (lang === 'pt-PT' || (!lang && /^pt/i.test(navigator.language || ''))) location.replace('/pt/' + location.hash)
  } catch (e) {
    // stay on this page
  }
})()
