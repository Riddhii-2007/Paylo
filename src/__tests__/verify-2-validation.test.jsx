import { describe, it, expect, beforeEach, beforeAll, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { db } from '../lib/db'
import { validateEntryDate, validateAmount, MAX_AMOUNT_MINOR } from '../lib/cycle'
import { AddExpenseSheet } from '../components/AddExpenseSheet'
import { Home } from '../screens/Home'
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

describe('Verify 2: Date and amount validation', () => {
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

  it('validateEntryDate rejects blank, invalid, pre-2000, and >1 year future dates', () => {
    const today = '2026-11-26'
    expect(validateEntryDate('', today)).toEqual({ valid: false, error: 'Enter a valid date.' })
    expect(validateEntryDate('2026-02-30', today)).toEqual({ valid: false, error: 'Enter a valid date.' })
    expect(validateEntryDate('1999-12-31', today)).toEqual({ valid: false, error: 'Date cannot be before 2000.' })
    expect(validateEntryDate('2028-01-01', today)).toEqual({ valid: false, error: 'Date cannot be more than 1 year in the future.' })
    expect(validateEntryDate('2026-11-26', today)).toEqual({ valid: true, error: null })
  })

  it('validateAmount rejects 0, negative, and > MAX_AMOUNT_MINOR', () => {
    expect(validateAmount(0, '₹').valid).toBe(false)
    expect(validateAmount(-100, '₹').valid).toBe(false)
    expect(validateAmount(MAX_AMOUNT_MINOR + 1, '₹').valid).toBe(false)
    expect(validateAmount(MAX_AMOUNT_MINOR, '₹').valid).toBe(true)
  })

  it('AddExpenseSheet disables Save and shows inline errors for blank/out-of-range dates and absurd amounts', async () => {
    render(<AddExpenseSheet isOpen={true} onClose={() => {}} currency="₹" />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save Expense' })).toBeTruthy()
    })

    const dialog = screen.getByRole('dialog')
    const amountInput = dialog.querySelector('input[inputmode="decimal"]')
    const dateInput = dialog.querySelector('input[type="date"]')
    const saveBtn = screen.getByRole('button', { name: 'Save Expense' })

    // Valid amount + blank date
    fireEvent.change(amountInput, { target: { value: '100' } })
    fireEvent.change(dateInput, { target: { value: '' } })
    expect(saveBtn.disabled).toBe(true)
    expect(screen.getByText('Enter a valid date.')).toBeTruthy()

    // Out-of-range pre-2000 date
    fireEvent.change(dateInput, { target: { value: '1999-05-01' } })
    expect(saveBtn.disabled).toBe(true)
    expect(screen.getByText('Date cannot be before 2000.')).toBeTruthy()

    // Out-of-range future date
    fireEvent.change(dateInput, { target: { value: '2099-01-01' } })
    expect(saveBtn.disabled).toBe(true)
    expect(screen.getByText('Date cannot be more than 1 year in the future.')).toBeTruthy()

    // Valid date + absurd amount (> MAX_AMOUNT_MINOR)
    fireEvent.change(dateInput, { target: { value: getTodayStr() } })
    fireEvent.change(amountInput, { target: { value: '999999999' } })
    expect(saveBtn.disabled).toBe(true)
    expect(screen.getByText(/Amount cannot exceed/)).toBeTruthy()
  })

  it('Home "Add extra money" sheet disables Save and shows inline errors for blank/out-of-range dates and absurd amounts', async () => {
    const today = getTodayStr()
    const cycleStart = `${today.slice(0, 7)}-01`
    await db.cycles.add({ startDate: cycleStart, income: 4000000, extras: [] })

    render(<Home />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Add extra money' })).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Add extra money' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Add to cycle' })).toBeTruthy()
    })

    const dialog = screen.getByRole('dialog')
    const amountInput = dialog.querySelector('input[inputmode="decimal"]')
    const dateInput = dialog.querySelector('input[type="date"]')
    const saveBtn = screen.getByRole('button', { name: 'Add to cycle' })

    // Valid amount + blank date
    fireEvent.change(amountInput, { target: { value: '500' } })
    fireEvent.change(dateInput, { target: { value: '' } })
    expect(saveBtn.disabled).toBe(true)
    expect(screen.getByText('Enter a valid date.')).toBeTruthy()

    // Out-of-range pre-2000 date
    fireEvent.change(dateInput, { target: { value: '1995-01-01' } })
    expect(saveBtn.disabled).toBe(true)
    expect(screen.getByText('Date cannot be before 2000.')).toBeTruthy()

    // Out-of-range future date
    fireEvent.change(dateInput, { target: { value: '2099-01-01' } })
    expect(saveBtn.disabled).toBe(true)
    expect(screen.getByText('Date cannot be more than 1 year in the future.')).toBeTruthy()

    // Valid date + absurd amount
    fireEvent.change(dateInput, { target: { value: today } })
    fireEvent.change(amountInput, { target: { value: '999999999' } })
    expect(saveBtn.disabled).toBe(true)
    expect(screen.getByText(/Amount cannot exceed/)).toBeTruthy()
  })
})
