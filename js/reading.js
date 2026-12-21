(() => {
  const article = document.querySelector('#article-container.post-content')
  const toc = document.getElementById('card-toc')
  const toggle = document.getElementById('mobile-toc-button')
  if (toc && toggle) {
    const sync = () => toggle.setAttribute('aria-expanded', String(toc.classList.contains('open')))
    new MutationObserver(sync).observe(toc, { attributes: true, attributeFilter: ['class'] })
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && toc.classList.contains('open')) {
        toc.classList.remove('open')
        toggle.focus()
      }
    })
    document.addEventListener('click', e => {
      if (!toggle.contains(e.target) && (!toc.contains(e.target) || e.target.closest('.toc-link'))) {
        toc.classList.remove('open')
      }
    })
  }

  // Give the existing hover menus a keyboard route.
  for (const group of document.querySelectorAll('#nav .site-page.group')) {
    group.tabIndex = 0
    group.setAttribute('role', 'button')
    group.setAttribute('aria-expanded', 'false')
    const parent = group.parentElement
    const open = state => {
      parent.classList.toggle('menu-open', state)
      group.setAttribute('aria-expanded', String(state))
    }
    group.addEventListener('click', () => open(!parent.classList.contains('menu-open')))
    parent.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        open(false)
        group.focus()
      } else if (event.target === group && ['Enter', ' ', 'ArrowDown'].includes(event.key)) {
        event.preventDefault()
        open(true)
        parent.querySelector('li a')?.focus()
      }
    })
    parent.addEventListener('focusout', event => {
      if (!parent.contains(event.relatedTarget)) open(false)
    })
    parent.addEventListener('mouseleave', () => open(false))
  }
  if (!article) return

  // Code lines that run off the right edge: fade the edge while there is more to scroll.
  for (const table of article.querySelectorAll('figure.highlight > table')) {
    const figure = table.parentElement
    const check = () => {
      figure.classList.toggle('scrolls', table.scrollWidth > table.clientWidth + 2)
      figure.classList.toggle('more-right', table.scrollLeft + table.clientWidth < table.scrollWidth - 2)
    }
    check()
    table.addEventListener('scroll', check, { passive: true })
    new ResizeObserver(check).observe(table)
  }

  // Progress bar: at most one layout read per frame.
  const bar = document.getElementById('reading-progress')
  let frame = 0
  const draw = () => {
    frame = 0
    const bounds = article.getBoundingClientRect()
    const start = 70
    const distance = Math.max(1, bounds.height - innerHeight + start)
    bar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, (start - bounds.top) / distance)) + ')'
  }
  const schedule = () => { frame ||= requestAnimationFrame(draw) }
  draw()
  addEventListener('scroll', schedule, { passive: true })
  addEventListener('resize', schedule)
  new ResizeObserver(schedule).observe(article)

  const status = document.createElement('div')
  status.className = 'link-status'
  status.setAttribute('role', 'status')
  document.body.append(status)
  let timeout
  for (const heading of article.querySelectorAll('h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]')) {
    const label = heading.textContent.trim()
    const anchor = heading.querySelector('a.headerlink') || document.createElement('a')
    if (!anchor.parentNode) heading.prepend(anchor)
    anchor.className = 'headerlink'
    anchor.href = '#' + encodeURIComponent(heading.id)
    anchor.title = 'Copy link to ' + label
    anchor.setAttribute('aria-label', anchor.title)
    anchor.textContent = '#'
    // The # jumps to the section and copies its link.
    anchor.addEventListener('click', async () => {
      const url = new URL(location.pathname, location.origin)
      url.hash = anchor.hash
      try {
        await navigator.clipboard.writeText(url.href)
        status.textContent = 'Section link copied'
        clearTimeout(timeout)
        timeout = setTimeout(() => { status.textContent = '' }, 1800)
      } catch {}
    })
    // Clicking the heading text only jumps.
    heading.addEventListener('click', event => {
      if (!event.target.closest('a,button') && !window.getSelection().toString()) location.hash = anchor.hash
    })
  }
})()
