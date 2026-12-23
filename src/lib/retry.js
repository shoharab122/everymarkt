// While a new version is being published, a file can be missing for a short time.
// If the page could not open because of that, try again a few times instead of staying blank.
const el = document.getElementById('root')
addEventListener('vite:preloadError', () => {
  if (el.childElementCount) return // the page is already open: leave it alone
  let n = 9
  try { const k = Number(sessionStorage.getItem('em_retry')) || 0; sessionStorage.setItem('em_retry', String(k + 1)); n = k } catch { /* storage unavailable */ }
  if (n < 5) setTimeout(() => location.reload(), 2000)
})
setTimeout(() => { if (el.childElementCount) try { sessionStorage.removeItem('em_retry') } catch { /* ignore */ } }, 8000)
