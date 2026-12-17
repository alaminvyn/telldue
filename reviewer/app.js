'use strict'
const reviewerOnly = true
const reviewEvidence = (bundle) => TelldueProofs.review(bundle)
async function route() {
  const current = ++view
  $('#nav').classList.remove('show')
  $('#menu').setAttribute('aria-expanded', 'false')
  app.innerHTML = '<p class="heading" role="status">Loading…</p>'
  scrollTo(0, 0)
  const [page, id] = location.hash.slice(1).split('/')
  try {
    if (page === 'review') importView()
    else if (page === 'guide') guide()
    else if (page === 'exercise') {
      const bundle = await historical()
      const result = await reviewEvidence(bundle)
      if (view === current)
        drawEvidence(
          bundle,
          result,
          ['0', '1', '2'].includes(id) ? Number(id) : 0,
        )
    } else await home(current)
  } catch {
    if (current === view)
      app.innerHTML =
        title(
          'Unresolved',
          'Evidence unavailable',
          'The browser could not verify this evidence.',
        ) + link('#review', 'Import a bundle')
  }
}
window.onhashchange = async () => {
  const current = view + 1
  await route()
  if (view === current) app.focus({ preventScroll: true })
}
route()
