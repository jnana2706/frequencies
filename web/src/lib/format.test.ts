import { describe, expect, it } from 'vitest'
import { artistsText, fmtBytes, fmtLong, fmtTime } from './format'

describe('format', () => {
  it('formats times', () => { expect(fmtTime(0)).toBe('0:00'); expect(fmtTime(215)).toBe('3:35'); expect(fmtTime(3725)).toBe('1:02:05'); expect(fmtTime(null)).toBe('--:--') })
  it('formats long durations', () => { expect(fmtLong(3600 + 600)).toBe('1 hr 10 min'); expect(fmtLong(300)).toBe('5 min') })
  it('joins artists', () => { expect(artistsText([{ name: 'A' }, { name: 'B' }])).toBe('A, B'); expect(artistsText([])).toBe('Unknown artist') })
  it('formats bytes', () => { expect(fmtBytes(2048)).toBe('2 KB'); expect(fmtBytes(5 * 1024 ** 2)).toBe('5.0 MB') })
})
