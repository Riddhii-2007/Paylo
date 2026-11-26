import { describe, it, expect } from 'vitest'
import { formatMoney, formatMoneyNoDecimals } from '../lib/format'
import { calculatePace } from '../lib/pace'

describe('Verify 7: Indian rupee grouping and pace singular/plural grammar', () => {
  it('formatMoney and formatMoneyNoDecimals with "₹" use Indian digit grouping (12,34,567)', () => {
    expect(formatMoney(123456700, '₹')).toBe('₹12,34,567')
    expect(formatMoney(234567800, '₹')).toBe('₹23,45,678')
    expect(formatMoneyNoDecimals(123456700, '₹')).toBe('₹12,34,567')
  })

  it('calculatePace uses "1 day" instead of "1 days" for runsOutInDays and daysEarly', () => {
    const cycle = { id: 'c1', startDate: '2026-10-01', income: 12500, extras: [] }

    // daysElapsed = 3, spent = 9000 -> avgPerDay = 3000
    // remaining = 3500 -> runsOutInDays = floor(3500 / 3000) = 1
    // daysLeft = 2 -> daysEarly = 2 - 1 = 1
    const bothOne = calculatePace({
      currentCycle: cycle,
      cycleExpenses: [{ amount: 9000, date: '2026-10-01' }],
      allCycles: [cycle],
      today: '2026-10-03',
      cycleDay: 1,
      currency: '₹',
      remaining: 3500,
      daysLeft: 2
    })
    expect(bothOne.runsOutInDays).toBe(1)
    expect(bothOne.daysEarly).toBe(1)
    expect(bothOne.paceMessage).toContain('in 1 day, about 1 day early.')
    expect(bothOne.paceMessage).not.toContain('1 days')

    // runsOutInDays = 1, daysEarly = 2
    const runOutOne = calculatePace({
      currentCycle: cycle,
      cycleExpenses: [{ amount: 9000, date: '2026-10-01' }],
      allCycles: [cycle],
      today: '2026-10-03',
      cycleDay: 1,
      currency: '₹',
      remaining: 3500,
      daysLeft: 3
    })
    expect(runOutOne.paceMessage).toContain('in 1 day, about 2 days early.')

    // runsOutInDays = 0, daysEarly = 1
    const earlyOne = calculatePace({
      currentCycle: cycle,
      cycleExpenses: [{ amount: 9000, date: '2026-10-01' }],
      allCycles: [cycle],
      today: '2026-10-03',
      cycleDay: 1,
      currency: '₹',
      remaining: 0,
      daysLeft: 1
    })
    expect(earlyOne.paceMessage).toContain('in 0 days, about 1 day early.')
  })
})
