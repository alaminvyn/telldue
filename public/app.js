'use strict'
const reviewerOnly = false
const roles = ['brand', 'creator']
let party
const reviewEvidence = (data) => api('review', data)
async function api(route, data) {
  const r = await fetch('/api/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  const v = await r.json()
  if (!r.ok) throw Error(v.error)
  return v
}
const b64 = (b) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
async function signingKey() {
  if (party) return party
  const db = await new Promise((resolve, reject) => {
    const op = indexedDB.open('telldue-keys', 1)
    op.onupgradeneeded = () => op.result.createObjectStore('signing')
    op.onerror = () => reject(Error('Local key storage unavailable'))
    op.onsuccess = () => resolve(op.result)
  })
  const load = () =>
    new Promise((resolve, reject) => {
      const op = db.transaction('signing').objectStore('signing').get('device')
      op.onsuccess = () => resolve(op.result)
      op.onerror = () => reject(Error('Unable to read key'))
    })
  let key = await load()
  if (!key) {
    key = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign', 'verify'],
    )
    await new Promise((resolve, reject) => {
      const tx = db.transaction('signing', 'readwrite')
      tx.objectStore('signing').add(key, 'device')
      tx.oncomplete = resolve
      tx.onabort = () => reject(Error('Reload to use the saved key'))
    })
  }
  db.close()
  party = {
    privateKey: key.privateKey,
    publicKey: b64(await crypto.subtle.exportKey('raw', key.publicKey)),
  }
  return party
}
function field(name, text, value = '', type = 'text') {
  return (
    '<label>' +
    text +
    '<input type="' +
    type +
    '" name="' +
    name +
    '" required value="' +
    esc(value) +
    '"></label>'
  )
}
function saved() {
  return JSON.parse(localStorage.getItem('agreements') || '{}')
}
function remember(id, info) {
  const list = saved()
  list[id] = { ...list[id], ...info }
  localStorage.setItem('agreements', JSON.stringify(list))
}
async function keysPanel() {
  const { publicKey } = await signingKey()
  return (
    '<section class="keybox"><b>Your browser signing key</b><p>Share this public key with the other participant. Keep this browser profile to sign. Clearing site data removes your private key.</p><code>' +
    publicKey +
    '</code><button id="copyKey" class="secondary">Copy public key</button></section>'
  )
}
function bindKey() {
  listen('#copyKey', async () => {
    await navigator.clipboard.writeText(party.publicKey)
    notice('Public key copied')
  })
}
async function campaigns() {
  const list = Object.entries(saved())
  app.innerHTML =
    title(
      'This browser',
      'Campaigns',
      'Open a saved agreement or share your public signing key.',
    ) +
    link('#new', 'Create campaign ↗') +
    '<section class="list">' +
    (list
      .map(([id, c]) =>
        link(
          '#campaign/' + encodeURIComponent(id),
          esc(c.title) + ' →',
          'item',
        ),
      )
      .join('') || '<p>There are no saved campaigns in this browser.</p>') +
    '</section>' +
    (await keysPanel())
  bindKey()
}
function dateLocal(t) {
  const d = new Date(t)
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
async function builder(c) {
  const m = c?.manifest,
    now = Date.now()
  app.innerHTML =
    title(
      'Agreement builder',
      m ? 'Revise agreement' : 'New campaign',
      'Select three public posts. Both participants must sign the same terms before capture.',
    ) +
    `<form id="builder"><section class="panel"><h2>Agreement</h2>
 ${field('title', 'Campaign name', m?.title || '')}${await keysPanel()}
 <div class="grid">${roles
   .map(
     (
       r,
       i,
     ) => `<div>${field(r, i ? 'Creator name' : 'Sponsor name', m?.parties[r].name)}
 ${field(r + 'Key', (i ? 'Creator' : 'Sponsor') + ' public key', m?.parties[r].key ?? (i ? '' : party.publicKey))}</div>`,
   )
   .join('')}</div>
 <p>The creator can copy their own key from Campaigns in a separate browser profile. Verify keys directly with each other.</p></section>
 <section class="panel"><h2>Deliverables</h2><p>Use AT URIs in the form at://did:plc:…/app.bsky.feed.post/…</p>
 ${[0, 1, 2].map((i) => field('post' + i, 'Post 0' + (i + 1), m?.posts[i].uri)).join('')}
 <button class="secondary" type="button" id="examples">Fill historical post URIs</button>
 ${field('goal', 'Minimum net increase in likes + reposts', m?.minimumNet ?? 1, 'number')}</section>
 <section class="panel"><h2>Measurement windows</h2><p>Local time · ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}. Each window lasts five minutes. Each set of three proofs must fall within 120 seconds.</p>
 <div class="grid">${phases.map((p, i) => field(p, (i ? 'Closing' : 'Opening') + ' start', dateLocal(m?.windowsUtc[p].startInclusive ?? now + (i ? 60 : 15) * 60000), 'datetime-local')).join('')}</div>
 <p>Saving a revision clears previous approvals. Drafts are stored only on this local server.</p>
 <button id="save">Resolve posts &amp; save draft →</button><p id="error" role="alert"></p></section></form>`
  $('#copyKey').type = 'button'
  bindKey()
  listen('#examples', async () => {
    const b = await historical()
    b.manifest.posts.forEach(
      (p, i) => ($('#builder').elements['post' + i].value = p.uri),
    )
  })
  $('#builder').onsubmit = async (e) => {
    e.preventDefault()
    const btn = $('#save')
    btn.disabled = true
    $('#error').textContent = 'Checking public post identities…'
    try {
      const f = Object.fromEntries(new FormData(e.target))
      const windowsUtc = Object.fromEntries(
        phases.map((p) => [
          p,
          {
            startInclusive: new Date(f[p]).toISOString(),
            endExclusive: new Date(+new Date(f[p]) + 300000).toISOString(),
          },
        ]),
      )
      const parties = Object.fromEntries(
        roles.map((r) => [r, { name: f[r].trim(), key: f[r + 'Key'].trim() }]),
      )
      const posts = await Promise.all(
        [0, 1, 2].map((i) => api('resolve', { uri: f['post' + i].trim() })),
      )
      const input = {
        title: f.title.trim(),
        posts,
        parties,
        minimumNet: Number(f.goal),
        windowsUtc,
        maximumPhaseSpreadMs: 120000,
      }
      let id = m?.id
      if (m)
        await api('edit', {
          input,
          id,
          token: saved()[id]?.token,
          version: await digest(m),
        })
      else {
        const created = await api('create', input)
        id = created.campaign.manifest.id
        remember(id, { token: created.token })
      }
      remember(id, { title: input.title })
      location.hash = 'campaign/' + id
    } catch (err) {
      $('#error').textContent = err.message
      btn.disabled = false
    }
  }
}
async function campaign(id) {
  const c = await api('read', { id }),
    m = c.manifest,
    version = await digest(m)
  const token = saved()[id]?.token
  remember(id, { title: m.title })
  const key = await signingKey()
  const editable = token && !c.reserved && !c.proofs.length && !c.failed
  const asBundle = {
    manifest: m,
    confirmations: c.confirmations,
    proofs: c.proofs,
  }
  const names = [
    'DRAFT',
    'AGREEMENT_PENDING',
    'AGREED',
    'OPENING_CAPTURE',
    'ACTIVE',
    'CLOSING_CAPTURE',
    'RECONCILED',
  ]
  app.innerHTML =
    title(
      'Revision ' + m.revision + ' · ' + c.state.replaceAll('_', ' '),
      m.title,
      'Target +' +
        fmt(m.minimumNet) +
        ' net likes and reposts across three posts.',
    ) +
    `<div class="actions"><button id="refresh" class="secondary">Refresh</button>
 ${editable ? link('#edit/' + id, 'Edit terms', 'secondary') : ''}
 ${editable && c.state === 'DRAFT' ? '<button id="send">Request confirmations</button>' : ''}
 ${c.pending ? '<button id="share">Copy review link</button>' : ''}
 ${c.outcome ? '<button id="result">Review ' + esc(c.outcome.decision) + ' →</button>' : ''}</div>
 <div class="timeline">${names.map((s, i) => '<span class="' + (i <= names.indexOf(c.state) ? 'on' : '') + '">' + s.toLowerCase().replaceAll('_', ' ') + '</span>').join('')}</div>
 <div class="grid">${roles
   .map(
     (
       r,
     ) => `<div class="panel">${label(r === 'brand' ? 'Sponsor' : 'Creator')}<h3>${esc(m.parties[r].name)}</h3>
 <p>${c.confirmations[r] ? 'Confirmed · key signature' : 'Awaiting confirmation'}</p>${details('Public key', m.parties[r].key)}
 ${c.state === 'AGREEMENT_PENDING' && !c.confirmations[r] && m.parties[r].key === key.publicKey ? '<button data-sign="' + r + '">Sign these terms as ' + r + '</button>' : ''}</div>`,
   )
   .join('')}</div>
 <p>Signing records approval of this exact manifest by the displayed browser key. Legal identity and control of posts require separate checks. Share the private review link only with intended participants on this local server.</p>
 <section class="panel"><h2>Evidence · ${c.proofs.length}/6</h2>
 ${['UNRESOLVED', 'EXPIRED'].includes(c.state) ? '<p>Capture incomplete. No obligation can be authorized.</p>' : ''}
 ${phases
   .map(
     (p) =>
       '<h3>' +
       p +
       '</h3><p>' +
       esc(m.windowsUtc[p].startInclusive) +
       ' to ' +
       esc(m.windowsUtc[p].endExclusive) +
       ' · UTC</p>' +
       m.posts
         .map((post, i) => {
           const att = c.proofs[i + (p === 'closing' ? 3 : 0)]
           return details(
             'Post 0' + (i + 1) + ' · ' + (att ? 'Signed' : 'Pending'),
             att || post,
           )
         })
         .join(''),
   )
   .join('')}
 <p>Maximum phase spread '+m.maximumPhaseSpreadMs/1000+' seconds. Capture requires the local operator.</p><p>Campaign ID · <code>${esc(m.id)}</code></p>
 ${details('Manifest · ' + short(version), canonical(m))}${details('SHA-256', version)}</section>`
  listen('#refresh', () => campaign(id))
  listen('#send', async () => {
    await api('edit', { id, token, version })
    await campaign(id)
  })
  listen('#share', async () => {
    await navigator.clipboard.writeText(location.href)
    notice('Local review link copied')
  })
  listen('[data-sign]', async (el) => {
    const role = el.dataset.sign
    const signature = b64(
      await crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' },
        key.privateKey,
        bytes('telldue.agree.v2|' + role + '|' + version),
      ),
    )
    await api('confirm', { id, role, signature })
    await campaign(id)
  })
  listen('#result', async () =>
    drawEvidence(asBundle, await api('review', asBundle)),
  )
}
async function route() {
  const v = ++view
  $('#nav').classList.remove('show')
  $('#menu').setAttribute('aria-expanded', 'false')
  app.innerHTML = '<p class="heading" role="status">Loading…</p>'
  scrollTo(0, 0)
  const [page, id] = location.hash.slice(1).split('/')
  try {
    if (page === 'exercise') {
      const data = await historical(),
        result = await api('review', data)
      if (v === view)
        drawEvidence(
          data,
          result,
          ['0', '1', '2'].includes(id) ? Number(id) : 0,
        )
    } else if (page === 'new') await builder()
    else if (page === 'edit') await builder(await api('read', { id }))
    else if (page === 'campaign') await campaign(id)
    else if (page === 'campaigns') await campaigns()
    else if (page === 'guide') guide()
    else if (page === 'review') importView()
    else await home(v)
  } catch {
    if (v !== view) return
    app.innerHTML =
      title(
        'Unable to open',
        'Check this record',
        'The local server or campaign may be unavailable. Refresh to try again.',
      ) + link('#campaigns', 'Back to campaigns')
  }
}
window.onhashchange = async () => {
  const nextView = view + 1
  await route()
  if (view === nextView) app.focus({ preventScroll: true })
}
route()
