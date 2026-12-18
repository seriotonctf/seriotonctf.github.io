'use strict'
;(() => {
  const root = document.documentElement
  const one = (s, el = document) => el.querySelector(s)
  const all = (s, el = document) => [...el.querySelectorAll(s)]
  const save = (key, value) => {
    try {
      localStorage.setItem('nagi.' + key, value)
    } catch {}
  }
  const read = (key) => {
    try {
      return localStorage.getItem('nagi.' + key)
    } catch {
      return null
    }
  }
  one('#mode').onclick = () => {
    root.dataset.mode = root.dataset.mode === 'dark' ? 'light' : 'dark'
    save('mode', root.dataset.mode)
  }
  const menu = one('#menu')
  const toggle = one('#toggle')
  function navigation(open) {
    menu.classList.toggle('open', open)
    toggle.setAttribute('aria-expanded', String(open))
  }
  toggle.onclick = () => navigation(!menu.classList.contains('open'))
  document.addEventListener('click', (e) => {
    if (!toggle.contains(e.target)) navigation(false)
  })

  const filters = one('.filters')
  if (filters) {
    const buttons = all('button', filters)
    const rows = all('[data-group]')
    function filter(key) {
      let count = 0
      for (const row of rows) {
        row.hidden = Boolean(key && key !== row.dataset.group)
        if (!row.hidden) count++
      }
      for (const b of buttons) b.setAttribute('aria-pressed', String(key === b.dataset.kind))
      one('#count').textContent = count
    }
    filters.hidden = false
    buttons.forEach((b) => (b.onclick = () => filter(b.dataset.kind)))
  }

  const dialog = one('#search')
  if (dialog) {
    const input = one('input', dialog)
    const results = one('.results', dialog)
    let index
    function render() {
      if (!index) return
      const words = input.value.trim().toLowerCase().split(/\s+/)
      const hits = index.filter((item) => words.every((word) => item.text.includes(word)))
      results.replaceChildren()
      if (!hits.length) results.textContent = 'No matching posts.'
      for (const hit of hits) {
        const link = document.createElement('a')
        link.href = hit.href
        link.textContent = hit.title
        const detail = document.createElement('small')
        detail.textContent = hit.summary
        link.append(detail)
        results.append(link)
      }
      dialog.scrollTop = 0
    }
    one('#find').onclick = async () => {
      navigation(false)
      dialog.showModal()
      input.select()
      if (!index) {
        results.textContent = 'Loading posts…'
        try {
          const base = new URL(document.body.dataset.root, location.href)
          const response = await fetch(new URL('nagi/index.json', base))
          if (!response.ok) throw Error()
          index = (await response.json()).map((post) => ({
            ...post,
            href: new URL('./' + post.path, base).href,
            text: [post.title, post.summary, ...post.tags].join(' ').toLowerCase(),
          }))
        } catch {
          results.textContent = 'Search is unavailable. Close and reopen to retry.'
          return
        }
      }
      render()
    }
    input.oninput = render
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        one('a', results)?.click()
      }
    }
    dialog.addEventListener('keydown', (e) => {
      if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return
      const entries = [input, ...all('a', results)]
      const next = entries.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)
      e.preventDefault()
      entries[(next + entries.length) % entries.length].focus()
    })
    dialog.onclick = (e) => {
      if (e.target === dialog) {
        const r = dialog.getBoundingClientRect()
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          dialog.close()
      }
    }
  }

  const controls = one('.controls')
  const text = one('.prose')
  const details = one('aside details')
  const narrow = matchMedia('(max-width:980px)')
  function focusMode(enabled) {
    const button = one('#focus')
    document.body.classList.toggle('focus', enabled)
    button.setAttribute('aria-pressed', String(enabled))
    button.textContent = enabled ? 'Exit focus' : 'Focus'
  }
  document.addEventListener('keydown', (e) => {
    if (
      document.querySelector('dialog[open]') ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.target.isContentEditable ||
      /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
    )
      return
    if (dialog && e.key === '/') {
      e.preventDefault()
      one('#find').click()
    }
    if (e.key === 'Escape') {
      if (menu.classList.contains('open')) {
        navigation(false)
        toggle.focus()
      } else if (document.body.classList.contains('focus')) {
        focusMode(false)
        one('#focus').focus({ preventScroll: true })
      } else if (narrow.matches && details?.open) {
        details.open = false
        one('summary', details).focus()
      }
    }
  })
  if (!text) return

  // One lightbox per article. Leave linked images and inline table icons alone.
  const pictures = all('img:not(a img, button img, table img)', text)
  if (pictures.length && window.HTMLDialogElement) {
    const viewer = document.createElement('dialog')
    viewer.className = 'image-viewer'
    viewer.setAttribute('aria-label', 'Image preview')
    viewer.innerHTML = `
      <div class="tools">
        <button type="button" aria-pressed="false">Zoom in</button>
        <button type="button" autofocus>Close</button>
      </div>
      <div class="canvas"><img alt=""></div>`
    document.body.append(viewer)
    const [zoom, close] = all('button', viewer)
    const canvas = one('.canvas', viewer)
    const preview = one('img', viewer)
    let source
    function magnify(on) {
      if (on) {
        const width = Math.max(preview.clientWidth * 2, preview.naturalWidth)
        preview.style.setProperty('--zoom-width', width + 'px')
      }
      canvas.classList.toggle('enlarged', on)
      zoom.textContent = on ? 'Fit image' : 'Zoom in'
      zoom.setAttribute('aria-pressed', String(on))
      canvas.scrollLeft = (canvas.scrollWidth - canvas.clientWidth) / 2
      canvas.scrollTop = (canvas.scrollHeight - canvas.clientHeight) / 2
    }
    zoom.onclick = preview.onclick = () => magnify(!canvas.classList.contains('enlarged'))
    viewer.onclick = (event) => {
      if (event.target === close || !event.target.closest('img,button')) viewer.close()
    }
    viewer.onclose = () => {
      magnify(false)
      preview.removeAttribute('src')
      source.focus({preventScroll: true})
    }
    for (const img of pictures) {
      img.tabIndex = 0
      img.setAttribute('role', 'button')
      img.setAttribute('aria-haspopup', 'dialog')
      img.setAttribute('aria-label', img.alt ? 'Enlarge ' + img.alt : 'Enlarge image')
      img.onclick = () => {
        source = img
        preview.alt = img.alt
        preview.src = img.currentSrc || img.src
        viewer.showModal()
      }
      img.onkeydown = (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          img.click()
        }
      }
    }
  }

  if (controls) {
    controls.hidden = false
    one('#focus').onclick = () => focusMode(!document.body.classList.contains('focus'))
    const wrap = one('#wrap')
    function setWrap(value) {
      text.dataset.wrap = value
      wrap.setAttribute('aria-pressed', value)
    }
    setWrap(read('wrap') || text.dataset.wrap)
    wrap.onclick = () => {
      setWrap(String(text.dataset.wrap !== 'true'))
      save('wrap', text.dataset.wrap)
    }
    for (const button of all('[data-step]')) {
      button.onclick = () => {
        const step = Number(button.dataset.step)
        const current = parseFloat(getComputedStyle(text).fontSize)
        const size = step ? Math.min(23, Math.max(14, current + step)) : Number(root.dataset.size)
        root.style.setProperty('--size', size + 'px')
        save('size', step ? size : '')
      }
    }
  }

  // A native range stays visible on systems with auto-hiding scrollbars.
  // Keep the block itself scrollable for touch, trackpads and keyboard users.
  const rails = new Map()
  const pending = new Set()
  let scheduled = false
  function measure() {
    scheduled = false
    const sizes = Array.from(pending, (block) => [block, block.clientWidth, block.scrollWidth])
    pending.clear()
    for (const [block, width, full] of sizes) {
      const rail = rails.get(block)
      rail.hidden = full <= width
      if (rail.hidden) continue
      rail.max = full - width
      rail.value = block.scrollLeft
      rail.style.setProperty('--thumb', Math.max(32, ((width - 24) * width) / full) + 'px')
    }
  }
  function queueBlock(block) {
    pending.add(block)
    if (!scheduled) requestAnimationFrame(measure)
    scheduled = true
  }
  const blockObserver = new ResizeObserver((entries) => {
    for (const { target } of entries) queueBlock(target.closest('.code-scroll'))
  })
  for (const block of all('figure.highlight, pre', text)) {
    if (block.matches('pre') && block.closest('figure.highlight')) continue
    const pre = block.matches('pre') ? block : one('.code pre, pre', block)
    if (!pre) continue
    const holder = document.createElement('div')
    holder.className = 'snippet'
    block.before(holder)
    const rail = document.createElement('input')
    rail.type = 'range'
    rail.className = 'code-rail'
    rail.hidden = true
    rail.setAttribute('aria-label', 'Scroll code horizontally')
    holder.append(block, rail)
    block.classList.add('code-scroll')
    rails.set(block, rail)
    rail.oninput = () => {
      block.scrollLeft = rail.valueAsNumber
    }
    block.addEventListener(
      'scroll',
      () => {
        rail.value = block.scrollLeft
      },
      { passive: true },
    )
    blockObserver.observe(block)
    if (pre !== block) blockObserver.observe(pre)
    if (text.dataset.copy === 'true' && navigator.clipboard?.writeText) {
      const copy = document.createElement('button')
      copy.textContent = 'Copy'
      copy.setAttribute('aria-label', 'Copy entire block')
      holder.classList.add('has-copy')
      holder.append(copy)
      copy.onclick = async () => {
        const clone = pre.cloneNode(true)
        all('br', clone).forEach((br) => br.replaceWith('\n'))
        try {
          await navigator.clipboard.writeText(clone.textContent)
          copy.textContent = 'Copied'
        } catch {
          copy.textContent = 'Denied'
        }
        setTimeout(() => {
          copy.textContent = 'Copy'
        }, 1500)
      }
    }
  }

  if (rails.size) {
    const refresh = () => rails.forEach((_, block) => queueBlock(block))
    document.fonts.ready.then(refresh)
    new MutationObserver(refresh).observe(text, {
      attributes: true,
      attributeFilter: ['data-wrap', 'style'],
    })
    new MutationObserver(refresh).observe(root, { attributes: true, attributeFilter: ['style'] })
  }

  const bar = one('#progress')
  const links = new Map()
  const groups = []
  function expand(group, open) {
    group.list.hidden = !open
    group.button.setAttribute('aria-expanded', String(open))
  }
  if (details) {
    const sync = () => {
      details.open = !narrow.matches
    }
    sync()
    narrow.addEventListener('change', sync)
    // Short outlines start open. Long outlines follow the reader unless pinned.
    const compact = all('a', details).length > 16
    for (const list of all('ol ol', details)) {
      const item = list.parentElement
      const label = one(':scope > a', item)
      if (!label) continue
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('aria-label', 'Toggle subsections of ' + label.textContent)
      list.before(button)
      const group = { item, list, button, pinned: !compact }
      groups.push(group)
      expand(group, group.pinned)
      button.onclick = () => {
        group.pinned = list.hidden
        expand(group, group.pinned)
      }
    }
    details.addEventListener('toggle', () => {
      if (details.open) revealActive()
    })
    for (const link of all('a', details)) {
      let id = link.hash.slice(1)
      try {
        id = decodeURIComponent(id)
      } catch {}
      const heading = document.getElementById(id)
      if (heading) links.set(heading, link)
      link.onclick = () => {
        if (narrow.matches) details.open = false
      }
    }
  }
  const sections = [...links.keys()]
  let active,
    queued = false
  function update() {
    queued = false
    if (bar) {
      const rect = text.getBoundingClientRect()
      const ratio = scrollY / Math.max(1, scrollY + rect.bottom - innerHeight)
      bar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, ratio)) + ')'
    }
    let lo = 0,
      hi = sections.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (sections[mid].getBoundingClientRect().top < 120) lo = mid + 1
      else hi = mid
    }
    const current = links.get(sections[lo - 1])
    if (current === active) return
    active?.removeAttribute('aria-current')
    active = current
    for (const group of groups) {
      const open =
        group.pinned || group.item.contains(active) || group.list.contains(document.activeElement)
      expand(group, open)
    }
    if (!active) return
    active.setAttribute('aria-current', 'location')
    revealActive()
  }
  function revealActive() {
    if (active && details.open && active.getClientRects().length) {
      const nav = one('nav', details)
      const rect = nav.getBoundingClientRect()
      const target = active.getBoundingClientRect()
      if (target.top < rect.top || target.bottom > rect.bottom)
        nav.scrollTop += target.top - rect.top - rect.height / 3
    }
  }
  function schedule() {
    if (!queued) requestAnimationFrame(update)
    queued = true
  }
  addEventListener('scroll', schedule, { passive: true })
  addEventListener('resize', schedule)
  new ResizeObserver(schedule).observe(text)
})()
