// Keep linked badges and illustrations that point elsewhere working as links.
if (window.Fancybox) {
  for (const image of document.querySelectorAll('.prose img[src]')) {
    const target = image.closest('picture') || image
    let link = image.closest('a')
    if (link && link.href !== image.src && !/\.(png|jpe?g|webp|gif|avif|svg)$/i.test(link.pathname)) continue
    if (!link) {
      link = document.createElement('a')
      link.href = image.currentSrc || image.src
      target.before(link)
      link.append(target)
    }
    link.dataset.fancybox = 'mochi'
    link.dataset.type = 'image'
    link.setAttribute('aria-label', 'Enlarge ' + (image.alt || 'image'))
  }
  Fancybox.bind('[data-fancybox="mochi"]', {
    Hash: false,
    Carousel: {
      Thumbs: { showOnStart: false },
      Toolbar: {
        display: {
          left: ['counter'],
          middle: ['zoomOut', 'zoomIn', 'toggle1to1', 'rotateCW', 'reset'],
          right: ['thumbs', 'close'],
        },
      },
      Zoomable: { Panzoom: { maxScale: 4 } },
    },
  })
}
