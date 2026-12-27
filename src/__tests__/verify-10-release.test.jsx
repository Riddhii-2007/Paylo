import { describe, it, expect, beforeEach, beforeAll, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

vi.mock('../components/PwaReloadToast', () => ({
  PwaReloadToast: () => null
}))

import { db } from '../lib/db'
import { DEFAULT_CATEGORIES } from '../lib/categories'
import { getTodayStr } from '../lib/format'
import { Settings } from '../screens/Settings'
import { Setup } from '../screens/Setup'
import { Cycles } from '../screens/Cycles'
import { History } from '../screens/History'
import App from '../App'

beforeAll(() => {
  if (!window.matchMedia) {
    window.matchMedia = () => ({
      matches: true,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    })
  }
})

describe('Verify 10: Release fixes and delete-cycle unassigned flow', () => {
  beforeEach(async () => {
    await db.settings.clear()
    await db.cycles.clear()
    await db.expenses.clear()
    window.location.hash = ''
  })

  afterEach(() => {
    cleanup()
    window.location.hash = ''
  })

  it('deleting a cycle preserves its expenses in DB and shows them under Unassigned in History', async () => {
    const today = getTodayStr()
    const currentMonthStart = `${today.slice(0, 7)}-01`
    const olderDate = '2025-01-01'
    await db.settings.bulkPut([
      { key: 'name', value: 'Test' },
      { key: 'currency', value: '₹' },
      { key: 'cycleDay', value: 1 },
      { key: 'categories', value: DEFAULT_CATEGORIES },
      { key: 'setupComplete', value: true },
      { key: 'openingSavings', value: 0 }
    ])
    await db.cycles.bulkAdd([
      { startDate: olderDate, income: 500000, extras: [], createdAt: 90 },
      { startDate: currentMonthStart, income: 500000, extras: [], createdAt: 100 }
    ])
    await db.expenses.add({ amount: 25000, categoryId: 'food', note: 'Kept lunch', date: today, createdAt: 101 })

    const { unmount } = render(<Cycles />)

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Edit cycle' }).length).toBe(2)
    })
    const editButtons = screen.getAllByRole('button', { name: 'Edit cycle' })
    fireEvent.click(editButtons[1])

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Delete cycle' })).toBeTruthy()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Delete cycle' }))

    await waitFor(() => {
      expect(screen.getByText(/will show as Unassigned/i)).toBeTruthy()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete cycle' }))

    await waitFor(async () => {
      expect(await db.cycles.count()).toBe(1)
      const expenses = await db.expenses.toArray()
      expect(expenses).toHaveLength(1)
      expect(expenses[0].note).toBe('Kept lunch')
    })

    unmount()

    render(<History />)
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Unassigned Expenses' })).toBeTruthy()
    })
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'unassigned' } })
    await waitFor(() => {
      expect(screen.getByText('Kept lunch')).toBeTruthy()
    })
  })

  it('Settings uses currency minor units for lowBalanceWarning and openingSavings (0-decimal JPY)', async () => {
    await db.settings.bulkPut([
      { key: 'name', value: 'Test' },
      { key: 'currency', value: 'JPY' },
      { key: 'cycleDay', value: 1 },
      { key: 'categories', value: DEFAULT_CATEGORIES },
      { key: 'lowBalanceWarning', value: 5000 },
      { key: 'openingSavings', value: 12000 },
      { key: 'setupComplete', value: true }
    ])

    render(<Settings />)

    await waitFor(() => {
      expect(screen.getByText('Low Balance Warning')).toBeTruthy()
    })

    const numberInputs = document.querySelectorAll('input[inputmode="decimal"]')
    const lowBalanceInput = numberInputs[0]
    const openingSavingsInput = numberInputs[1]

    await waitFor(() => {
      expect(lowBalanceInput.value).toBe('5000')
      expect(openingSavingsInput.value).toBe('12000')
    })

    fireEvent.change(lowBalanceInput, { target: { value: '7500' } })
    fireEvent.blur(lowBalanceInput)

    fireEvent.change(openingSavingsInput, { target: { value: '20000' } })
    fireEvent.blur(openingSavingsInput)

    await waitFor(async () => {
      expect((await db.settings.get('lowBalanceWarning')).value).toBe(7500)
      expect((await db.settings.get('openingSavings')).value).toBe(20000)
    })
  })

  it('Settings renders "Last backup: N days ago." when backup is overdue', async () => {
    const twentyDaysAgo = Date.now() - 20 * 24 * 3600 * 1000
    await db.settings.bulkPut([
      { key: 'name', value: 'Test' },
      { key: 'currency', value: '₹' },
      { key: 'cycleDay', value: 1 },
      { key: 'categories', value: DEFAULT_CATEGORIES },
      { key: 'lastBackup', value: twentyDaysAgo },
      { key: 'setupComplete', value: true }
    ])

    render(<Settings />)

    await waitFor(() => {
      expect(screen.getByText(/Last backup: 20 days ago\./)).toBeTruthy()
    })
  })

  it('Settings uses a neutral name placeholder', async () => {
    await db.settings.bulkPut([
      { key: 'name', value: '' },
      { key: 'currency', value: '₹' },
      { key: 'cycleDay', value: 1 },
      { key: 'categories', value: DEFAULT_CATEGORIES },
      { key: 'setupComplete', value: true }
    ])

    render(<Settings />)

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Your name')).toBeTruthy()
    })
  })

  it('Setup uses PayDayPickerSheet instead of a native select', async () => {
    const { container } = render(<Setup onComplete={() => {}} />)

    expect(container.querySelector('select')).toBeNull()

    const payDayTrigger = screen.getByRole('button', { name: '22' })
    fireEvent.click(payDayTrigger)

    await waitFor(() => {
      expect(screen.getByText('Select Pay Day')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Last day of the month' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Last day of the month' })).toBeTruthy()
    })
  })

  it('App falls back to Home for unknown hash routes', async () => {
    const today = getTodayStr()
    await db.settings.bulkPut([
      { key: 'name', value: 'Alex' },
      { key: 'currency', value: '₹' },
      { key: 'cycleDay', value: 1 },
      { key: 'categories', value: DEFAULT_CATEGORIES },
      { key: 'setupComplete', value: true },
      { key: 'openingSavings', value: 0 }
    ])
    await db.cycles.add({ startDate: `${today.slice(0, 7)}-01`, income: 100000, extras: [], createdAt: 1 })
    window.location.hash = '#unknown-route'

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText(/Good (morning|afternoon|evening), Alex/)).toBeTruthy()
    })
  })
})
