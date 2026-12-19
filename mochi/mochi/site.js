const $ = (selector) => document.querySelector(selector)
const root = document.documentElement
$('#mode').onclick = () => {
  root.dataset.mode = root.dataset.mode === 'dark' ? 'light' : 'dark'
  try {
    localStorage.mochi = root.dataset.mode
  } catch {}
}
const views = document.querySelectorAll('.switch button')
function setView(grid) {
  $('.posts')?.classList.toggle('grid', grid)
  views.forEach((b, i) =>
    b.setAttribute('aria-pressed', String(Boolean(i) === grid)),
  )
}
views.forEach(
  (b, i) =>
    (b.onclick = () => {
      setView(Boolean(i))
      try {
        localStorage.mochiGrid = i
      } catch {}
    }),
)
try {
  setView(localStorage.mochiGrid === '1')
} catch {}
const dialog = $('dialog'),
  field = dialog.querySelector('input'),
  results = $('#results')
let posts
function filterPosts() {
  const terms = field.value.toLowerCase().trim().split(/\s+/)
  results.replaceChildren()
  for (const post of posts || []) {
    const haystack = (post.title + ' ' + post.keywords).toLowerCase()
    if (!terms.every((term) => haystack.includes(term))) continue
    const link = document.createElement('a')
    link.textContent = post.title
    link.href = dialog.dataset.root + post.path
    results.append(link)
  }
  if (!results.childElementCount) results.textContent = 'No matching posts.'
}
field.oninput = filterPosts
$('#find').onclick = async () => {
  dialog.showModal()
  field.focus()
  field.select()
  try {
    results.textContent = 'Loading…'
    posts ||= await (
      await fetch(dialog.dataset.root + 'mochi/index.json')
    ).json()
    filterPosts()
  } catch {
    results.textContent = 'Search unavailable. Try again later.'
  }
}
field.onkeydown = (event) => {
  if (event.key === 'Enter') {
    event.preventDefault()
    results.querySelector('a')?.click()
  }
}
document.addEventListener('keydown', (event) => {
  if (
    !dialog.open && !document.querySelector(".fancybox__container") &&
    event.key === '/' &&
    !event.target.closest('input,textarea,[contenteditable]')
  ) {
    event.preventDefault()
    $('#find').click()
  }
})
document
  .querySelectorAll('.prose figure.highlight,.prose pre')
  .forEach((block) => {
    if (block.matches('pre') && block.closest('figure.highlight')) return
    const wrap = document.createElement('div'),
      button = document.createElement('button')
    wrap.className = 'snippet'
    block.before(wrap)
    wrap.append(block, button)
    button.textContent = 'Copy'
    button.onclick = async () => {
      const code = block.querySelector('.code pre') || block
      try {
        await navigator.clipboard.writeText(code.innerText)
        button.textContent = 'Copied!'
      } catch {
        window.getSelection().selectAllChildren(code)
        button.textContent = 'Selected'
      }
      setTimeout(() => (button.textContent = 'Copy'), 1600)
    }
  })
const progress = $('#progress')
if (progress) {
  const anchors = [...document.querySelectorAll('.toc-link')].map((link) => {
    let id = link.hash.slice(1)
    try {
      id = decodeURIComponent(id)
    } catch {}
    return [link, document.getElementById(id)]
  })
  function update() {
    progress.style.width =
      (100 * scrollY) / Math.max(1, root.scrollHeight - innerHeight) + '%'
    const current = anchors
      .filter(([, h]) => h && h.getBoundingClientRect().top < 100)
      .pop()
    anchors.forEach((pair) =>
      pair[0].classList.toggle('active', pair === current),
    )
  }
  update()
  addEventListener('scroll', update, { passive: true })
  addEventListener('resize', update)
}
dialog.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault()
    dialog.close()
  }
})
dialog.onclick = (event) => {
  if (event.target !== dialog) return
  const box = dialog.getBoundingClientRect()
  if (
    event.clientX < box.left ||
    event.clientX > box.right ||
    event.clientY < box.top ||
    event.clientY > box.bottom
  )
    dialog.close()
}

$('#lost-search')?.addEventListener('click', () => $('#find').click())
