import { describe, it, expect, beforeEach, beforeAll, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { db } from '../lib/db'
import { getLargeAmountConfirmationMessage } from '../lib/cycle'
import { Setup } from '../screens/Setup'
import { StartCycleSheet } from '../components/StartCycleSheet'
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

describe('Verify 3: Large amount confirmation and cycle createdAt', () => {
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

  it('getLargeAmountConfirmationMessage handles prev > 0, no prev, and prev === 0', () => {
    // With previous cycle (₹50,000 = 5,000,000 minor)
    expect(getLargeAmountConfirmationMessage(50_000_000, 5_000_000, '₹')).toBeNull()
    expect(getLargeAmountConfirmationMessage(50_000_001, 5_000_000, '₹')).toContain('much larger than last cycle')

    // Without previous cycle
    expect(getLargeAmountConfirmationMessage(5_000_000, null, '₹')).toBeNull()
    expect(getLargeAmountConfirmationMessage(60_000_000, undefined, '₹')).toContain('very large amount')

    // With previous income of 0
    expect(getLargeAmountConfirmationMessage(5_000_000, 0, '₹')).toBeNull()
    expect(getLargeAmountConfirmationMessage(234_567_800, 0, '₹')).toContain('very large amount')
  })

  it('Setup shows large-amount confirmation and adds createdAt to the new cycle', async () => {
    await db.settings.clear()
    const onComplete = vi.fn()
    render(<Setup onComplete={onComplete} />)

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    await waitFor(() => {
      expect(screen.getByText('How much did you receive this time?')).toBeTruthy()
    })

    const amountInput = document.querySelector('input[inputmode="decimal"]')
    fireEvent.change(amountInput, { target: { value: '2345678' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start tracking' }))

    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeTruthy()
      expect(screen.getByText(/very large amount/i)).toBeTruthy()
    })
    expect(onComplete).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Yes, save' }))

    await waitFor(async () => {
      expect(onComplete).toHaveBeenCalledTimes(1)
      const cycles = await db.cycles.toArray()
      expect(cycles.length).toBe(1)
      expect(cycles[0].income).toBe(234567800)
      expect(typeof cycles[0].createdAt).toBe('number')
      expect(cycles[0].createdAt).toBeGreaterThan(0)
    })
  })

  it('StartCycleSheet shows large-amount confirmation without a previous cycle and sets createdAt', async () => {
    const onClose = vi.fn()
    render(
      <StartCycleSheet
        isOpen={true}
        onClose={onClose}
        sortedCycles={[]}
        cycleDay={1}
        currency="₹"
      />
    )

    const dialog = screen.getByRole('dialog')
    const dateInput = dialog.querySelector('input[type="date"]')
    const amountInput = dialog.querySelector('input[inputmode="decimal"]')
    fireEvent.change(dateInput, { target: { value: getTodayStr() } })
    fireEvent.change(amountInput, { target: { value: '2345678' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start Cycle' }))

    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeTruthy()
      expect(screen.getByText(/very large amount/i)).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Yes, save' }))

    await waitFor(async () => {
      expect(onClose).toHaveBeenCalled()
      const cycles = await db.cycles.toArray()
      expect(cycles.length).toBe(1)
      expect(cycles[0].income).toBe(234567800)
      expect(typeof cycles[0].createdAt).toBe('number')
      expect(cycles[0].createdAt).toBeGreaterThan(0)
    })
  })

  it('Home edit cycle shows large-amount confirmation when > 10x previous cycle', async () => {
    const today = getTodayStr()
    const currentMonthStart = `${today.slice(0, 7)}-01`
    await db.cycles.bulkAdd([
      { startDate: '2026-08-01', income: 100000, extras: [] },
      { startDate: currentMonthStart, income: 100000, extras: [] }
    ])

    render(<Home />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Edit cycle' })).toBeTruthy()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Edit cycle' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy()
    })

    const dialog = screen.getByRole('dialog')
    const amountInput = dialog.querySelector('input[inputmode="decimal"]')
    fireEvent.change(amountInput, { target: { value: '20000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeTruthy()
      expect(screen.getByText(/much larger than last cycle/i)).toBeTruthy()
    })
  })

  it('Cycles edit cycle shows large-amount confirmation when there is no previous cycle', async () => {
    const today = getTodayStr()
    const currentMonthStart = `${today.slice(0, 7)}-01`
    await db.cycles.add({ startDate: currentMonthStart, income: 100000, extras: [] })

    render(<Cycles />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Edit cycle' })).toBeTruthy()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Edit cycle' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy()
    })

    const dialog = screen.getByRole('dialog')
    const amountInput = dialog.querySelector('input[inputmode="decimal"]')
    fireEvent.change(amountInput, { target: { value: '2345678' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeTruthy()
      expect(screen.getByText(/very large amount/i)).toBeTruthy()
    })
  })
})
