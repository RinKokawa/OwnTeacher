import './slash.css'

// Freeze only the outgoing exercise. The live lesson can advance and save immediately.
export function playSlash(button: HTMLElement) {
  const viewer = button.closest<HTMLElement>('.viewer')
  const page = button.closest<HTMLElement>('.learning > .reveal')
  if (!viewer || !page || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  viewer.querySelector(':scope > .slash-fx')?.remove()
  const pane = viewer.getBoundingClientRect()
  const rect = page.getBoundingClientRect()
  const fx = document.createElement('div')
  fx.className = 'slash-fx'
  fx.inert = true
  fx.setAttribute('aria-hidden', 'true')
  Object.assign(fx.style, {
    left: `${pane.left}px`, top: `${pane.top}px`, width: `${pane.width}px`, height: `${pane.height}px`,
  })
  const rise = pane.height * 0.38
  fx.style.setProperty('--cut-angle', `${-Math.atan2(rise, pane.width)}rad`)
  fx.style.setProperty('--cut-length', `${Math.hypot(pane.width, rise) + 40}px`)
  function layer(name: string) {
    const el = document.createElement('div')
    el.className = name
    fx.append(el)
    return el
  }
  const image = page.cloneNode(true) as HTMLElement
  image.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'))
  image.classList.remove('reveal')
  Object.assign(image.style, {
    position: 'absolute', top: `${rect.top - pane.top}px`, left: `${rect.left - pane.left}px`, width: `${rect.width}px`,
  })
  layer('learning cut-upper').append(image)
  layer('learning cut-lower').append(image.cloneNode(true))
  layer('cut-blade')
  for (let i = 0; i < 18; i++) {
    const spark = layer('cut-spark')
    spark.style.setProperty('--angle', `${i * 137.5}deg`)
    spark.style.setProperty('--reach', `${65 + (i * 47) % 115}px`)
  }
  layer('cut-seal').textContent = '斩'
  viewer.append(fx)
  window.setTimeout(() => fx.remove(), 750)
}
