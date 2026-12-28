export type Rating = 'helpful' | 'skip' | 'clear'

export function ratingKey(value: string) {
  const url = new URL(value)
  if (url.hostname === 'www.bilibili.com')
    return 'bili:' + url.pathname.split('/')[2] + ':' + (Number(url.searchParams.get('p')) || 1)
  if (url.hostname === 'www.youtube.com') return 'youtube:' + url.searchParams.get('v')
  return value
}

export type Sample = {
  rating?: Rating
  position: number
  duration: number
  rate: number
  playing: boolean
  part: number
  timestamp: number
  completed?: boolean
}
export type Progress = Pick<Sample, 'position' | 'duration' | 'part'> & { watched: number; complete?: boolean }

export function nextProgress(old: Progress | undefined, sample: Sample, added: number): Progress {
  const { position, duration, part } = sample
  // Sampling runs once a second. Only natural playback into the final interval
  // completes a part; seeking directly to the end isn't a completion.
  const finished = sample.completed ?? (added > 0 && duration - position <= Math.max(0.1, sample.rate * 1.1))
  return {
    position, duration, part,
    watched: (old?.watched || 0) + added,
    complete: finished || (old?.part === part && !!old.complete),
  }
}

// Count real seconds, not the playhead offset. Ignore discontinuities and sleep.
export function watchedSeconds(previous: Sample | undefined, next: Sample) {
  if (!previous?.playing || previous.part !== next.part || previous.rate <= 0) return 0
  const elapsed = (next.timestamp - previous.timestamp) / 1000
  const played = (next.position - previous.position) / previous.rate
  if (elapsed <= 0 || elapsed > 3 || played <= 0 || played > elapsed + 0.3) return 0
  return Math.min(played, elapsed)
}

export function clock(value: number) {
  const seconds = Math.floor(value)
  const pad = (n: number) => String(n).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  return (hours ? `${hours}:` : '') + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60)
}

export function progressLabel(p: Progress) {
  const part = p.part > 1 ? `第 ${p.part} 集 · ` : ''
  return `已观看 ${clock(p.watched)} · ${part}播至 ${clock(p.position)} / ${clock(p.duration)}`
}
