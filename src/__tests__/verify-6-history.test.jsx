import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { filterExpenses } from '../lib/history'
import { DEFAULT_CATEGORIES } from '../lib/categories'
import { History } from '../screens/History'
import { db } from '../lib/db'
import { getTodayStr } from '../lib/format'

describe('Verify 6: History amount search and category chips', () => {
  const sampleExpenses = [
    { id: 1, amount: 1234500, categoryId: 'food', note: 'Rent', date: '2026-11-26', createdAt: 100 },
    { id: 2, amount: 1050, categoryId: 'transport', note: 'Tea', date: '2026-11-26', createdAt: 200 },
    { id: 3, amount: 98765, categoryId: 'other', note: 'Ramen', date: '2026-11-26', createdAt: 300 }
  ]

  beforeEach(async () => {
    await db.settings.clear()
    await db.cycles.clear()
    await db.expenses.clear()
  })

  afterEach(() => {
    cleanup()
  })

  it('filterExpenses matches comma-formatted "12,345" and decimal "10.50"', () => {
    const commaMatches = filterExpenses(sampleExpenses, 'all', '12,345', DEFAULT_CATEGORIES, '₹')
    expect(commaMatches.map(e => e.id)).toEqual([1])

    const decimalMatches = filterExpenses(sampleExpenses, 'all', '10.50', DEFAULT_CATEGORIES, '₹')
    expect(decimalMatches.map(e => e.id)).toEqual([2])
  })

  it('filterExpenses supports 0-decimal currencies like JPY', () => {
    const jpyMatches = filterExpenses(sampleExpenses, 'all', '98,765', DEFAULT_CATEGORIES, 'JPY')
    expect(jpyMatches.map(e => e.id)).toEqual([3])
  })

  it('History renders only one "Other" filter chip and uses user currency in search', async () => {
    const today = getTodayStr()
    await db.settings.bulkPut([
      { key: 'currency', value: 'JPY' },
      { key: 'cycleDay', value: 1 },
      { key: 'categories', value: DEFAULT_CATEGORIES }
    ])
    await db.cycles.add({ startDate: `${today.slice(0, 7)}-01`, income: 100000, extras: [] })
    await db.expenses.add({ amount: 12345, categoryId: 'food', note: 'Dinner', date: today, createdAt: 100 })

    render(<History />)

    await waitFor(() => {
      expect(screen.getByText('History')).toBeTruthy()
    })

    const otherChips = screen.getAllByRole('button', { name: /Other/ })
    expect(otherChips).toHaveLength(1)

    const searchInput = screen.getByPlaceholderText('Search note or amount...')
    fireEvent.change(searchInput, { target: { value: '12,345' } })

    await waitFor(() => {
      expect(screen.getByText('Dinner')).toBeTruthy()
    })
  })
})
