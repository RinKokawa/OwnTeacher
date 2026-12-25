export const sky = '#38bdf8'

export function parseAccent(value: string) {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim())
  return match ? '#' + match[1].toLowerCase() : null
}

// Keep the chosen swatch intact. Only adjust foreground tones when contrast is low.
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastTone(hex: string, dark: boolean, minimum: number) {
  const bg = luminance(dark ? '#191a1c' : '#ffffff')
  for (let step = 0; step < 100; step++) {
    const tone = '#' + [1, 3, 5].map(i => {
      const channel = parseInt(hex.slice(i, i + 2), 16)
      return Math.round(channel + ((dark ? 255 : 0) - channel) * step / 100).toString(16).padStart(2, '0')
    }).join('')
    const fg = luminance(tone)
    if ((Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05) >= minimum) return tone
  }
  return dark ? '#ffffff' : '#000000'
}
