const pad = (n: number) => String(n).padStart(2, '0')

/** mm:ss, or h:mm:ss for an hour or more. */
export function fmtClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00'
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = Math.floor(seconds % 60)
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

export const toMB = (bytes: number) => bytes / (1024 * 1024)

export interface Chapter { name: string; start: number; end: number }

/** "0:09:08" → 548 */
export const clockToSeconds = (clock: string) => clock.split(':').reduce((total, part) => total * 60 + Number(part), 0)
