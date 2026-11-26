import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { db } from '../lib/db'
import { AddExpenseSheet } from '../components/AddExpenseSheet'
import { getTodayStr } from '../lib/format'

describe('Verify 8: Overspending with zero savings', () => {
  beforeEach(async () => {
    await db.settings.clear()
    await db.cycles.clear()
    await db.expenses.clear()
    await db.settings.bulkPut([
      { key: 'currency', value: '₹' },
      { key: 'cycleDay', value: 1 },
      { key: 'openingSavings', value: 0 }
    ])
  })

  afterEach(() => {
    cleanup()
  })

  it('shows "Overspent" warning with "Save anyway" when savings are zero, and saves the expense', async () => {
    const today = getTodayStr()
    await db.cycles.add({ startDate: `${today.slice(0, 7)}-01`, income: 100000, extras: [] })
    const onClose = vi.fn()

    render(<AddExpenseSheet isOpen={true} onClose={onClose} currency="₹" />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save Expense' })).toBeTruthy()
    })

    const dialog = screen.getByRole('dialog')
    const amountInput = dialog.querySelector('input[inputmode="decimal"]')
    fireEvent.change(amountInput, { target: { value: '2500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Expense' }))

    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeTruthy()
      expect(screen.getByText('Overspent')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Save anyway' })).toBeTruthy()
    })
    expect(screen.queryByText('Insufficient Funds')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Save anyway' }))

    await waitFor(async () => {
      expect(onClose).toHaveBeenCalledTimes(1)
      const exps = await db.expenses.toArray()
      expect(exps.length).toBe(1)
      expect(exps[0].amount).toBe(250000)
    })
  })
})
