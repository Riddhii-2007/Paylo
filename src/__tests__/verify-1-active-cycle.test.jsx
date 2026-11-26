import { describe, it, expect, beforeEach, beforeAll, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { db } from '../lib/db'
import { Home } from '../screens/Home'
import { Cycles } from '../screens/Cycles'
import { getTodayStr } from '../lib/format'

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

describe('Verify 1: Home and Cycles active-cycle flows', () => {
  beforeEach(async () => {
    await db.settings.clear()
    await db.cycles.clear()
    await db.expenses.clear()
    await db.settings.bulkPut([
      { key: 'name', value: 'Test' },
      { key: 'currency', value: '₹' },
      { key: 'cycleDay', value: 1 },
      { key: 'setupComplete', value: true },
      { key: 'openingSavings', value: 0 }
    ])
  })

  afterEach(() => {
    cleanup()
  })

  it('Home with an ended cycle has no "Cycle ended" card and "Start new cycle" opens the sheet', async () => {
    // Past cycle (2026-08-01 ends 2026-08-31 with cycleDay 1; today is after it)
    await db.cycles.add({ startDate: '2026-08-01', income: 4000000, extras: [] })

    render(<Home />)

    await waitFor(() => {
      expect(screen.getByText('No active cycle for today.')).toBeTruthy()
    })
    expect(screen.queryByText('Cycle ended')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Start new cycle' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Start Cycle' })).toBeTruthy()
    })
  })

  it('Home with no active cycle allows adding an expense', async () => {
    await db.cycles.add({ startDate: '2026-08-01', income: 4000000, extras: [] })

    render(<Home />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Add Expense' })).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Add Expense' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save Expense' })).toBeTruthy()
    })

    const dialog = screen.getByRole('dialog')
    const amountInput = dialog.querySelector('input[inputmode="decimal"]')
    fireEvent.change(amountInput, { target: { value: '250' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Expense' }))

    await waitFor(async () => {
      const exps = await db.expenses.toArray()
      expect(exps.length).toBe(1)
      expect(exps[0].amount).toBe(25000)
      expect(exps[0].date).toBe(getTodayStr())
    })
  })

  it('Cycles tab has a working "Start new cycle" button that opens the sheet and saves a cycle', async () => {
    render(<Cycles />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Start new cycle' })).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Start new cycle' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Start Cycle' })).toBeTruthy()
    })

    const dialog = screen.getByRole('dialog')
    const dateInput = dialog.querySelector('input[type="date"]')
    const amountInput = dialog.querySelector('input[inputmode="decimal"]')
    fireEvent.change(dateInput, { target: { value: getTodayStr() } })
    fireEvent.change(amountInput, { target: { value: '5000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start Cycle' }))

    await waitFor(async () => {
      const cycles = await db.cycles.toArray()
      expect(cycles.length).toBe(1)
      expect(cycles[0].income).toBe(500000)
    })
  })
})
