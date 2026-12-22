/* Morpho for Hexo. No dependencies. */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var $ = function (sel, ctx) { return (ctx || doc).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); };
  var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  var ICON = {
    copy: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
    check: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'
  };

  /* ---------------------------------------------------------------- */
  /* Appearance                                                        */
  /* ---------------------------------------------------------------- */

  var dark = matchMedia('(prefers-color-scheme: dark)');

  /* The hero can have a picture per theme. The one on screen stays until the other is ready. */
  function loadScene(isDark) {
    var pic = $('[data-scene="' + (isDark ? 'dark' : 'light') + '"]');
    if (!pic) return null;
    var img = $('img', pic), source = $('source', pic);
    if (!img.getAttribute('src')) {
      if (source) source.srcset = source.getAttribute('data-srcset');
      img.src = img.getAttribute('data-src');
    }
    return pic;
  }

  function showScene(isDark) {
    var night = $('[data-scene="dark"]');
    if (!night || night.classList.contains('is-on') === isDark) return;
    var pic = loadScene(isDark);
    var swap = function () {
      // The theme may have changed again while the picture was loading.
      if ((root.getAttribute('data-theme') === 'dark') !== isDark) return;
      $$('[data-scene]').forEach(function (p) { p.classList.toggle('is-on', p === pic); });
    };
    var img = $('img', pic);
    if (img.decode) img.decode().then(swap, swap);
    else if (img.complete) swap();
    else img.onload = img.onerror = swap;
  }

  function applyAppearance(mode) {
    var isDark = mode === 'dark' || (mode === 'auto' && dark.matches);
    root.setAttribute('data-appearance', mode);
    root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    showScene(isDark);
    var bar = $('meta[name="theme-color"]');
    if (bar) bar.content = isDark ? '#0a0e18' : '#f4f6fa';
    var btn = $('[data-appearance-toggle]');
    if (btn) {
      var label = btn.getAttribute(isDark ? 'data-label-light' : 'data-label-dark');
      btn.title = label;
      btn.setAttribute('aria-label', label);
    }
    var giscus = $('iframe.giscus-frame');
    if (giscus) giscus.contentWindow.postMessage({ giscus: { setConfig: { theme: isDark ? 'dark' : 'light' } } }, 'https://giscus.app');
  }

  function initAppearance() {
    var btn = $('[data-appearance-toggle]');
    var mode = root.getAttribute('data-appearance') || 'auto';
    applyAppearance(mode);
    if (btn) btn.addEventListener('click', function () {
      // Every click changes what you see. Landing on what the system uses goes back
      // to following the system.
      // `mode` is what was asked for last: on a slow device a second tap can arrive
      // before the first change is drawn.
      var toDark = !(mode === 'dark' || (mode === 'auto' && dark.matches));
      var next = mode = toDark === dark.matches ? 'auto' : (toDark ? 'dark' : 'light');
      try { localStorage.setItem('morpho-appearance', next); } catch (e) {}
      var swap = function () { applyAppearance(next); };
      if (doc.startViewTransition && !reduceMotion.matches) doc.startViewTransition(swap);
      else swap();
    });
    // Reaching for the button is enough of a hint to fetch the other picture.
    if (btn) ['pointerenter', 'touchstart', 'focus'].forEach(function (type) {
      btn.addEventListener(type, function () { loadScene(root.getAttribute('data-theme') !== 'dark'); }, { passive: true, once: true });
    });
    dark.addEventListener('change', function () {
      if (mode === 'auto') applyAppearance('auto');
    });
  }

  /* ---------------------------------------------------------------- */
  /* Sheen: the pointer moves the gradient in the hero title           */
  /* Written on the hero only, so nothing else restyles. Desktop only.   */
  /* ---------------------------------------------------------------- */

  function initSheen() {
    var field = $('[data-sheen-field]');
    if (!field || reduceMotion.matches || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    var tx = 0.5, ty = 0.3, x = tx, y = ty, raf = 0, visible = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(field);
    }
    function tick() {
      x += (tx - x) * 0.12;
      y += (ty - y) * 0.12;
      field.style.setProperty('--sx', x.toFixed(3));
      field.style.setProperty('--sy', y.toFixed(3));
      raf = Math.abs(tx - x) > 0.002 || Math.abs(ty - y) > 0.002 ? requestAnimationFrame(tick) : 0;
    }
    addEventListener('pointermove', function (e) {
      if (!visible) return;
      tx = e.clientX / innerWidth;
      ty = e.clientY / innerHeight;
      if (!raf) raf = requestAnimationFrame(tick);
    }, { passive: true });
  }

  /* ---------------------------------------------------------------- */
  /* Scrolling: header, progress, back to top, table of contents         */
  /* One passive listener and one frame callback. Positions are measured */
  /* once and again only when the page size changes, never per frame.    */
  /* ---------------------------------------------------------------- */

  function initScroll() {
    var header = $('[data-header]');
    var bar = $('[data-progress]');
    var toTop = $('[data-to-top]');
    var ring = $('[data-top-ring]');
    var prose = $('.is-post [data-prose]');
    var search = $('[data-search]');
    var toc = $('[data-toc]');
    var tocBar = toc && $('[data-toc-bar]', toc);
    var tocScroll = toc && $('[data-toc-scroll]', toc);
    var tocInner = toc && $('[data-toc-inner]', toc);
    var tocBtn = $('[data-toc-open]');
    var tocItems = [];
    var proseTop = 0, proseEnd = 1, docEnd = 1;
    var lastY = -1, anchorY = 0, ticking = false;
    var state = { scrolled: null, hidden: null, top: null, active: null, progress: -1, tocBtn: null };

    if (toc) {
      tocItems = $$('.toc-link', toc).map(function (a) {
        var id = decodeURIComponent((a.getAttribute('href') || '').slice(1));
        return { link: a, target: doc.getElementById(id), y: 0 };
      }).filter(function (i) { return i.target; });
    }

    function measure() {
      var sy = scrollY;
      docEnd = Math.max(1, root.scrollHeight - innerHeight);
      if (prose) {
        var r = prose.getBoundingClientRect();
        proseTop = r.top + sy;
        proseEnd = Math.max(1, r.height - innerHeight * 0.6);
      }
      for (var i = 0; i < tocItems.length; i++) tocItems[i].y = tocItems[i].target.getBoundingClientRect().top + sy;
      lastY = -1;
      if (toc) followToc();
      schedule();
    }

    function update() {
      ticking = false;
      var y = scrollY;
      if (y === lastY) return;
      lastY = y;

      if (header) {
        var scrolled = y > 8;
        if (scrolled !== state.scrolled) { header.classList.toggle('is-scrolled', scrolled); state.scrolled = scrolled; }
        var busy = header.querySelector('.is-open') || (search && !search.hidden);
        var hidden = state.hidden;
        // Small movements are ignored so the header does not flicker.
        if (y < 320) { hidden = false; anchorY = y; }
        else if (!busy && Math.abs(y - anchorY) > 6) { hidden = y > anchorY; anchorY = y; }
        if (hidden !== state.hidden) { header.classList.toggle('is-hidden', hidden); state.hidden = hidden; }
      }

      var p = prose ? Math.min(1, Math.max(0, (y - proseTop) / proseEnd)) : Math.min(1, y / docEnd);
      p = Math.round(p * 500) / 500;
      if (p !== state.progress) {
        state.progress = p;
        if (bar) bar.style.transform = 'scaleX(' + p + ')';
        if (ring) ring.style.strokeDashoffset = (113.1 * (1 - p)).toFixed(1);
      }
      var showTop = y > 600;
      if (toTop && showTop !== state.top) { toTop.classList.toggle('is-visible', showTop); state.top = showTop; }

      if (tocBtn) {
        var showToc = y > proseTop - innerHeight * 0.6;
        if (showToc !== state.tocBtn) { tocBtn.classList.toggle('is-visible', showToc); state.tocBtn = showToc; }
      }

      if (tocItems.length) {
        var line = y + innerHeight * 0.28;
        var idx = 0;
        for (var i = 0; i < tocItems.length; i++) { if (tocItems[i].y <= line) idx = i; else break; }
        if (idx !== state.active) {
          if (state.active !== null) tocItems[state.active].link.classList.remove('is-active');
          tocItems[idx].link.classList.add('is-active');
          state.active = idx;
          followToc();
        }
      }
    }

    // The rail is as tall as the list and scrolls with it, so it always ends at the
    // active entry, which is kept in view inside a long table of contents.
    function followToc() {
      if (state.active === null) return;
      var l = tocItems[state.active].link;
      if (tocBar) tocBar.style.transform = 'scaleY(' + ((l.offsetTop + l.offsetHeight) / Math.max(1, tocInner.offsetHeight)).toFixed(4) + ')';
      var off = l.offsetTop - tocScroll.scrollTop;
      if (off < 40 || off > tocScroll.clientHeight - 60) tocScroll.scrollTop = l.offsetTop - tocScroll.clientHeight / 2;
    }

    function schedule() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', measure, { passive: true });
    addEventListener('load', measure);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(measure);
    // Lazy images and folded code change the page height after load.
    if ('ResizeObserver' in window && prose) {
      var pending = 0;
      new ResizeObserver(function () { clearTimeout(pending); pending = setTimeout(measure, 120); }).observe(prose);
    }
    measure();

    if (toTop) toTop.addEventListener('click', function () {
      scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      var main = $('#main');
      if (main) main.focus({ preventScroll: true });
    });
  }

  /* ---------------------------------------------------------------- */
  /* Mobile menu                                                       */
  /* ---------------------------------------------------------------- */

  function initMenu() {
    var btn = $('[data-menu-toggle]');
    var nav = $('[data-nav]');
    if (!btn || !nav) return;
    function set(open) {
      nav.classList.toggle('is-open', open);
      if (open) { var h = $('[data-header]'); if (h) h.classList.remove('is-hidden'); }
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', btn.getAttribute(open ? 'data-label-close' : 'data-label-open'));
    }
    btn.addEventListener('click', function () { set(!nav.classList.contains('is-open')); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('is-open')) { set(false); btn.focus(); } });
    doc.addEventListener('click', function (e) {
      if (nav.classList.contains('is-open') && !nav.contains(e.target) && !btn.contains(e.target)) set(false);
    });
  }

  /* ---------------------------------------------------------------- */
  /* Table of contents as a sheet, on screens without room for a column */
  /* ---------------------------------------------------------------- */

  function initTocSheet() {
    var panel = $('[data-toc-panel]');
    var btn = $('[data-toc-open]');
    if (!panel || !btn) return;
    var wide = matchMedia('(min-width: 1081px)');
    function set(open, keepFocus) {
      if (open === panel.classList.contains('is-open')) return;
      panel.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
      doc.body.style.overflow = open ? 'hidden' : '';
      if (open) {
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        panel.setAttribute('aria-label', btn.getAttribute('aria-label'));
        ($('.toc-link.is-active', panel) || $('.toc-link', panel)).focus({ preventScroll: true });
      } else {
        ['role', 'aria-modal', 'aria-label'].forEach(function (a) { panel.removeAttribute(a); });
        if (!keepFocus) btn.focus({ preventScroll: true });
      }
    }
    btn.addEventListener('click', function () { set(true); });
    $$('[data-toc-close]').forEach(function (b) { b.addEventListener('click', function () { set(false); }); });
    panel.addEventListener('click', function (e) { if (e.target.closest('.toc-link')) set(false, true); });
    wide.addEventListener('change', function () { set(false, true); });
    doc.addEventListener('keydown', function (e) {
      if (!panel.classList.contains('is-open')) return;
      if (e.key === 'Escape') { e.preventDefault(); set(false); }
      if (e.key === 'Tab') {
        var f = $$('a[href], button', panel);
        if (e.shiftKey && doc.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && doc.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* Copying                                                           */
  /* ---------------------------------------------------------------- */

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      doc.body.appendChild(ta);
      ta.select();
      try { doc.execCommand('copy') ? resolve() : reject(); } catch (e) { reject(e); }
      ta.remove();
    });
  }

  function flash(btn, doneLabel) {
    // Clicked again while still showing "Copied": only extend the message.
    clearTimeout(btn.flashTimer);
    if (!btn.classList.contains('is-done')) {
      btn.flashHTML = btn.innerHTML;
      btn.classList.add('is-done');
      btn.innerHTML = ICON.check + '<span role="status"></span>';
      btn.lastChild.textContent = doneLabel;
    }
    btn.flashTimer = setTimeout(function () {
      btn.classList.remove('is-done');
      btn.innerHTML = btn.flashHTML;
    }, 1600);
  }

  /* ---------------------------------------------------------------- */
  /* Clicks: one delegated listener for code copy, folding, copy-link, */
  /* and images. Code toolbars are built at site build time.            */
  /* ---------------------------------------------------------------- */

  function codeText(fig) {
    var lines;
    if (fig.classList.contains('is-terminal')) {
      // Commands only, without their prompts.
      lines = $$('.line.is-cmd', fig).map(function (l) {
        var c = l.cloneNode(true);
        $$('.m-prompt', c).forEach(function (p) { p.remove(); });
        return c.textContent;
      }).filter(function (t) { return t.trim(); });
      return lines.join('\n');
    }
    var code = fig.querySelector('td.code pre') || fig.querySelector('pre');
    lines = $$('.line', code);
    return (lines.length ? lines.map(function (l) { return l.textContent; }).join('\n') : code.innerText).replace(/\n$/, '');
  }

  function openLightbox(img) {
    var box = doc.createElement('div');
    box.className = 'lightbox';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    var full = doc.createElement('img');
    full.src = img.currentSrc || img.src;
    full.alt = img.alt;
    box.appendChild(full);
    if (img.alt) {
      var cap = doc.createElement('p');
      cap.className = 'lightbox-caption';
      cap.textContent = img.alt;
      box.appendChild(cap);
    }
    function close() {
      box.remove();
      doc.body.style.overflow = '';
      doc.removeEventListener('keydown', onKey);
      img.focus({ preventScroll: true });
    }
    function onKey(e) {
      if (e.key === 'Tab') e.preventDefault(); // nothing else to reach while the image is open
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); close(); }
    }
    doc.body.style.overflow = 'hidden';
    box.addEventListener('click', close);
    doc.addEventListener('keydown', onKey);
    doc.body.appendChild(box);
    box.tabIndex = -1;
    box.focus();
  }

  function zoomable(el) {
    if (!el || el.tagName !== 'IMG' || el.closest('a')) return null;
    var prose = el.closest('[data-prose]');
    return prose && prose.getAttribute('data-lightbox') !== '0' ? el : null;
  }

  function initClicks() {
    var prose = $('[data-prose]');
    var copied = (prose && prose.getAttribute('data-copied')) || 'Copied';
    var collapse = (prose && prose.getAttribute('data-collapse')) || 'Collapse';

    doc.addEventListener('click', function (e) {
      var t = e.target;
      var btn = t.closest && t.closest('[data-copy-code], [data-expand-code], [data-copy-text]');
      if (btn) {
        if (btn.hasAttribute('data-copy-code')) {
          copyText(codeText(btn.closest('figure'))).then(function () { flash(btn, copied); });
        } else if (btn.hasAttribute('data-expand-code')) {
          var fig = btn.closest('figure');
          var folded = fig.classList.toggle('is-folded');
          btn.textContent = folded ? btn.getAttribute('data-label') : collapse;
          btn.setAttribute('aria-expanded', String(!folded));
          if (folded) fig.scrollIntoView({ block: 'nearest', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
        } else {
          copyText(btn.getAttribute('data-copy-text')).then(function () { flash(btn, btn.getAttribute('data-done') || copied); });
        }
        return;
      }
      var img = zoomable(t);
      if (img) openLightbox(img);
    });

    // Images are keyboard reachable without touching each one up front:
    // the first focus into the post makes them focusable.
    if (prose && prose.getAttribute('data-lightbox') !== '0') {
      prose.classList.add('has-zoom');
      doc.addEventListener('keydown', function (e) {
        if ((e.key === 'Enter' || e.key === ' ') && zoomable(e.target)) { e.preventDefault(); openLightbox(e.target); }
      });
      var once = function () {
        $$('img', prose).forEach(function (img) { if (zoomable(img)) { img.tabIndex = 0; img.setAttribute('role', 'button'); } });
        prose.removeEventListener('focusin', once, true);
      };
      prose.addEventListener('focusin', once, true);
      doc.addEventListener('keydown', function first(e) { if (e.key === 'Tab') { once(); doc.removeEventListener('keydown', first); } });
    }
  }

  // Code and tables that scroll sideways get a tab stop, so the keyboard can scroll them.
  function initScrollers() {
    function mark() {
      var boxes = $$('[data-prose] .highlight-scroll, [data-prose] .table-wrap');
      var wide = boxes.map(function (b) { return b.scrollWidth > b.clientWidth + 1; });
      boxes.forEach(function (b, i) {
        if (wide[i]) { b.tabIndex = 0; b.setAttribute('role', 'group'); b.setAttribute('aria-label', b.className === 'table-wrap' ? 'Table' : 'Code'); }
        else { b.removeAttribute('tabindex'); b.removeAttribute('role'); b.removeAttribute('aria-label'); }
      });
    }
    var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 200); };
    var width = innerWidth, timer;
    idle(mark);
    addEventListener('resize', function () {
      if (innerWidth === width) return;
      width = innerWidth;
      clearTimeout(timer);
      timer = setTimeout(mark, 250);
    }, { passive: true });
  }

  /* ---------------------------------------------------------------- */
  /* Tabs (from the {% tabs %} tag)                                    */
  /* ---------------------------------------------------------------- */

  function initTabs() {
    $$('[data-tabs]').forEach(function (group) {
      var tabs = $$('[role="tab"]', group);
      function select(tab) {
        tabs.forEach(function (t) {
          var on = t === tab;
          t.setAttribute('aria-selected', String(on));
          t.tabIndex = on ? 0 : -1;
          var panel = doc.getElementById(t.getAttribute('aria-controls'));
          if (panel) panel.hidden = !on;
        });
      }
      tabs.forEach(function (tab, i) {
        tab.addEventListener('click', function () { select(tab); });
        tab.addEventListener('keydown', function (e) {
          var n = null;
          if (e.key === 'ArrowRight') n = tabs[(i + 1) % tabs.length];
          if (e.key === 'ArrowLeft') n = tabs[(i - 1 + tabs.length) % tabs.length];
          if (e.key === 'Home') n = tabs[0];
          if (e.key === 'End') n = tabs[tabs.length - 1];
          if (n) { e.preventDefault(); select(n); n.focus(); }
        });
      });
    });
  }

  /* ---------------------------------------------------------------- */
  /* Grid or list view for the post list, remembered between visits     */
  /* ---------------------------------------------------------------- */

  function initLayoutToggle() {
    var group = $('[data-view-toggle]');
    if (!group) return;
    var buttons = $$('[data-view]', group);
    var view = root.getAttribute('data-view');
    function sync() {
      var v = root.getAttribute('data-view');
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === v)); });
    }
    buttons.forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-view');
        if (v === view) return;
        view = v;
        try { localStorage.setItem('morpho-view', v); } catch (e) {}
        var swap = function () { root.setAttribute('data-view', v); sync(); };
        if (doc.startViewTransition && !reduceMotion.matches) doc.startViewTransition(swap);
        else swap();
      });
    });
    sync();
  }

  /* ---------------------------------------------------------------- */
  /* Search                                                            */
  /* ---------------------------------------------------------------- */

  function initSearch() {
    var box = $('[data-search]');
    if (!box) return;
    var input = $('[data-search-input]', box);
    var results = $('[data-search-results]', box);
    var index = null;
    var loading = null;
    var selected = -1;
    var lastFocus = null;
    var msg = function (key) { return box.getAttribute('data-' + key) || ''; };

    $$('[data-mod-key]').forEach(function (k) { k.textContent = isMac ? '⌘ K' : 'Ctrl K'; });

    function load() {
      if (index) return Promise.resolve(index);
      if (loading) return loading;
      loading = fetch(box.getAttribute('data-index'))
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (data) {
          index = data.map(function (d) {
            return { title: d.t, url: d.u, date: d.d, tags: d.g || [],
              lt: (d.t || '').toLowerCase(), lg: (d.g || []).concat(d.c || []).join(' ').toLowerCase(),
              parts: (d.s || []).map(function (p) { return { id: p[0], head: p[1], text: p[2], lh: p[1].toLowerCase(), lx: p[2].toLowerCase() }; }) };
          });
          return index;
        })
        .catch(function (err) { loading = null; throw err; });
      return loading;
    }

    function open() {
      if (!box.hidden) return;
      lastFocus = doc.activeElement;
      box.hidden = false;
      doc.body.style.overflow = 'hidden';
      input.focus();
      input.select();
      load().then(function () { if (input.value) run(); }).catch(function () { hint(msg('error')); });
    }
    function close() {
      if (box.hidden) return;
      box.hidden = true;
      doc.body.style.overflow = '';
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
    function hint(text) { results.innerHTML = '<p class="search-hint">' + esc(text) + '</p>'; selected = -1; }

    function mark(text, terms) {
      // Odd pieces of the split are the matches. Escaping comes last, so a search for
      // "amp" never matches inside an escaped "&".
      var re = new RegExp('(' + terms.map(escRe).join('|') + ')', 'gi');
      return String(text).split(re).map(function (s, i) { return i % 2 ? '<mark>' + esc(s) + '</mark>' : esc(s); }).join('');
    }

    // Text around the best match: the whole phrase if it is there, else the first term found.
    // `lead` is how much comes before it, short where only one line is shown.
    function snippet(part, terms, lead) {
      if (!part) return '';
      var pos = part.lx.indexOf(terms.join(' '));
      for (var i = 0; i < terms.length && pos < 0; i++) pos = part.lx.indexOf(terms[i]);
      var start = Math.max(0, pos - lead);
      var s = part.text.slice(start, start + 180);
      if (start > 0) s = '…' + s.replace(/^\S*\s/, '');
      return s;
    }

    // Every term must appear somewhere in the post. Title hits outrank tag hits, then
    // section headings, then text. Returns the post with its best sections, or null.
    function match(item, terms, phrase) {
      var total = 0, i, t, s;
      var found = terms.map(function () { return false; });
      var parts = item.parts.map(function (p) {
        var hits = 0, ps = 0;
        terms.forEach(function (term, k) {
          var h = p.lh.indexOf(term) >= 0, x = p.lx.indexOf(term) >= 0;
          if (!h && !x) return;
          found[k] = true;
          hits++;
          ps += (h ? 6 : 0) + (x ? 2 : 0);
        });
        if (hits && terms.length > 1) ps += p.lh.indexOf(phrase) >= 0 ? 8 : p.lx.indexOf(phrase) >= 0 ? 4 : 0;
        return { part: p, hits: hits, s: ps + hits * 4 };
      }).filter(function (p) { return p.hits; });
      for (i = 0; i < terms.length; i++) {
        t = terms[i];
        s = item.lt.indexOf(t) === 0 ? 14 : item.lt.indexOf(t) > 0 ? 10 : 0;
        if (item.lg.indexOf(t) >= 0) s += 6;
        if (!s && !found[i]) return null;
        total += s;
      }
      if (terms.length > 1 && item.lt.indexOf(phrase) >= 0) total += 12;
      parts.sort(function (a, b) { return b.s - a.s; });
      if (parts.length) total += parts[0].s;
      return { item: item, s: total, parts: parts };
    }

    function run() {
      var q = input.value.trim().toLowerCase().replace(/\s+/g, ' ');
      if (!q) { hint(msg('empty')); return; }
      if (!index) { hint(msg('loading')); return; }
      var terms = q.split(' ');
      var hits = index.map(function (item) { return match(item, terms, q); }).filter(Boolean)
        .sort(function (a, b) { return b.s - a.s || (b.item.date > a.item.date ? 1 : -1); })
        .slice(0, 12);
      if (!hits.length) { hint(msg('none').replace('{q}', input.value.trim())); return; }
      var n = 0;
      var row = function (cls, url, body) {
        return '<a class="search-item' + cls + '" role="option" id="sr-' + (n++) + '" aria-selected="false" href="' + esc(url) + '">' + body + '</a>';
      };
      results.innerHTML = hits.map(function (h) {
        var it = h.item;
        var meta = [it.date].concat(it.tags.slice(0, 3).map(function (t) { return '#' + t; })).filter(Boolean);
        // The post itself, then up to three sections that match best.
        var subs = h.parts.filter(function (p) { return p.part.id; }).slice(0, 3);
        var intro = subs.length ? '' : snippet(h.parts[0] ? h.parts[0].part : it.parts[0], terms, 60);
        return row('', it.url,
          '<span class="search-item-title">' + mark(it.title, terms) + '</span>' +
          (meta.length ? '<span class="search-item-meta">' + meta.map(function (m) { return '<span>' + esc(m) + '</span>'; }).join('') + '</span>' : '') +
          (intro ? '<span class="search-item-text">' + mark(intro, terms) + '</span>' : '')) +
          subs.map(function (p) {
            return row(' is-section', it.url + '#' + p.part.id,
              '<span class="search-item-title">' + mark(p.part.head, terms) + '</span>' +
              (p.part.text ? '<span class="search-item-text">' + mark(snippet(p.part, terms, 18), terms) + '</span>' : ''));
          }).join('');
      }).join('');
      results.scrollTop = 0;
      // Enter opens the post when its title or tags match, else the section that does.
      var best = hits[0], own = best.item.lt + ' ' + best.item.lg;
      var named = terms.some(function (t) { return own.indexOf(t) >= 0; });
      select(!named && best.parts[0] && best.parts[0].part.id ? 1 : 0);
    }

    function select(i) {
      var items = $$('.search-item', results);
      if (!items.length) return;
      selected = (i + items.length) % items.length;
      items.forEach(function (el, j) { el.setAttribute('aria-selected', String(j === selected)); });
      input.setAttribute('aria-activedescendant', items[selected].id);
      items[selected].scrollIntoView({ block: 'nearest' });
    }

    var debounce;
    input.addEventListener('input', function () {
      clearTimeout(debounce);
      debounce = setTimeout(function () { load().then(run).catch(function () { hint(msg('error')); }); }, 60);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); select(selected + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); select(selected - 1); }
      else if (e.key === 'Enter') {
        var el = $$('.search-item', results)[selected];
        if (el) { e.preventDefault(); el.click(); }
      }
    });
    results.addEventListener('mousemove', function (e) {
      var el = e.target.closest('.search-item');
      if (el) select($$('.search-item', results).indexOf(el));
    });

    $$('[data-search-open]').forEach(function (b) { b.addEventListener('click', open); });
    // A result can be a section of the page already open: close, then let the link scroll.
    results.addEventListener('click', function (e) {
      if (e.target.closest('.search-item') && !e.metaKey && !e.ctrlKey) { lastFocus = null; close(); }
    });
    $$('[data-search-close]', box).forEach(function (b) { b.addEventListener('click', close); });
    doc.addEventListener('keydown', function (e) {
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '')) || e.target.isContentEditable;
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); box.hidden ? open() : close(); }
      else if (e.key === '/' && !typing && box.hidden) { e.preventDefault(); open(); }
      else if (e.key === 'Escape' && !box.hidden) { e.preventDefault(); close(); }
      else if (e.key === 'Tab' && !box.hidden) {
        // Keep focus inside the dialog.
        var f = $$('input, button, a[href]', box).filter(function (el) { return el.offsetParent !== null; });
        if (!f.length) return;
        if (e.shiftKey && doc.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && doc.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    // Warm the index when the reader shows intent.
    $$('[data-search-open]').forEach(function (b) {
      b.addEventListener('pointerenter', function () { load().catch(function () {}); }, { once: true });
    });
  }

  /* ---------------------------------------------------------------- */
  /* Comments (loaded when scrolled near)                              */
  /* ---------------------------------------------------------------- */

  function initComments() {
    var el = $('[data-comments]');
    if (!el) return;
    var mount = $('[data-comments-mount]', el);
    var provider = el.getAttribute('data-comments');
    var isDark = root.getAttribute('data-theme') === 'dark';
    function inject() {
      var s = doc.createElement('script');
      s.async = true;
      s.crossOrigin = 'anonymous';
      if (provider === 'giscus') {
        s.src = 'https://giscus.app/client.js';
        var attrs = {
          'data-repo': el.dataset.repo, 'data-repo-id': el.dataset.repoId,
          'data-category': el.dataset.category, 'data-category-id': el.dataset.categoryId,
          'data-mapping': el.dataset.mapping, 'data-reactions-enabled': el.dataset.reactions,
          'data-emit-metadata': '0', 'data-input-position': 'top', 'data-lang': el.dataset.lang,
          'data-theme': isDark ? 'dark' : 'light', 'data-loading': 'lazy'
        };
        Object.keys(attrs).forEach(function (k) { s.setAttribute(k, attrs[k]); });
      } else if (provider === 'utterances') {
        s.src = 'https://utteranc.es/client.js';
        s.setAttribute('repo', el.dataset.repo);
        s.setAttribute('issue-term', el.dataset.issueTerm);
        s.setAttribute('theme', isDark ? 'github-dark' : 'github-light');
      } else return;
      mount.appendChild(s);
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { io.disconnect(); inject(); }
      }, { rootMargin: '600px 0px' });
      io.observe(el);
    } else inject();
  }

  /* ---------------------------------------------------------------- */

  function init() {
    initAppearance();
    initScroll();
    initMenu();
    initTocSheet();
    initClicks();
    initScrollers();
    initTabs();
    initLayoutToggle();
    initSearch();
    initComments();
    initSheen();
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
