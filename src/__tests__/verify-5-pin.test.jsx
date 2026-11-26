import { describe, it, expect, beforeEach, beforeAll, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

vi.mock('../components/PwaReloadToast', () => ({
  PwaReloadToast: () => null
}))

import { db } from '../lib/db'
import { createPinRecord } from '../lib/pinAuth'
import { importJson, exportJson } from '../lib/backup'
import { PinLockScreen } from '../components/PinLockScreen'
import App from '../App'
import { getTodayStr } from '../lib/format'

beforeAll(async () => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) {
    const { webcrypto } = await import('node:crypto')
    globalThis.crypto = webcrypto
  }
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

describe('Verify 5: PIN lock behavior and persistence', () => {
  beforeEach(async () => {
    window.location.hash = ''
    await db.settings.clear()
    await db.cycles.clear()
    await db.expenses.clear()
  })

  afterEach(() => {
    cleanup()
  })

  it('lockout survives component remount', async () => {
    const onUnlock = async () => false
    const { unmount } = render(<PinLockScreen onUnlock={onUnlock} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Unlock' })).toBeTruthy()
    })

    for (let i = 0; i < 3; i++) {
      const input = document.querySelector('input[type="password"]')
      fireEvent.change(input, { target: { value: '0000' } })
      fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
      if (i < 2) {
        await waitFor(() => {
          expect(screen.getByText(new RegExp(`Wrong PIN \\(${i + 1}/3 attempts\\)`))).toBeTruthy()
        })
      }
    }

    await waitFor(() => {
      expect(screen.getByText('Too many wrong attempts.')).toBeTruthy()
    })

    unmount()

    render(<PinLockScreen onUnlock={onUnlock} />)
    await waitFor(() => {
      expect(screen.getByText('Too many wrong attempts.')).toBeTruthy()
    })
    const inputAfterRemount = document.querySelector('input[type="password"]')
    expect(inputAfterRemount.disabled).toBe(true)
  })

  it('setting or changing a PIN in Settings does not instantly lock the current session', async () => {
    window.location.hash = 'settings'
    await db.settings.bulkPut([
      { key: 'name', value: 'Test' },
      { key: 'currency', value: '₹' },
      { key: 'cycleDay', value: 1 },
      { key: 'setupComplete', value: true }
    ])

    render(<App />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Set PIN' })).toBeTruthy()
    })
    expect(screen.queryByText('Enter PIN')).toBeNull()

    // Set a new PIN via Settings UI
    fireEvent.click(screen.getByRole('button', { name: 'Set PIN' }))
    fireEvent.change(screen.getByPlaceholderText('New PIN'), { target: { value: '1234' } })
    fireEvent.change(screen.getByPlaceholderText('Confirm'), { target: { value: '1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save PIN' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Change PIN' })).toBeTruthy()
    })
    await new Promise(r => setTimeout(r, 80))
    expect(screen.queryByText('Enter PIN')).toBeNull()

    // Change the PIN via Settings UI
    fireEvent.click(screen.getByRole('button', { name: 'Change PIN' }))
    fireEvent.change(screen.getByPlaceholderText('New PIN'), { target: { value: '5678' } })
    fireEvent.change(screen.getByPlaceholderText('Confirm'), { target: { value: '5678' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save PIN' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Change PIN' })).toBeTruthy()
    })
    await new Promise(r => setTimeout(r, 80))
    expect(screen.queryByText('Enter PIN')).toBeNull()
  })

  it('unlocking with a legacy plain-text PIN migrates to hash without relocking', async () => {
    await db.settings.bulkPut([
      { key: 'name', value: 'Test' },
      { key: 'currency', value: '₹' },
      { key: 'cycleDay', value: 1 },
      { key: 'setupComplete', value: true },
      { key: 'pin', value: '1234' }
    ])

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('Enter PIN')).toBeTruthy()
    })

    const input = document.querySelector('input[type="password"]')
    fireEvent.change(input, { target: { value: '1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))

    await waitFor(() => {
      expect(screen.queryByText('Enter PIN')).toBeNull()
      expect(screen.getByText('No active cycle for today.')).toBeTruthy()
    })

    // Ensure it stays unlocked after liveQuery observes the migrated hash
    await new Promise(r => setTimeout(r, 80))
    expect(screen.queryByText('Enter PIN')).toBeNull()

    const stored = await db.settings.get('pin')
    expect(typeof stored.value).toBe('object')
    expect(stored.value).toHaveProperty('salt')
    expect(stored.value).toHaveProperty('hash')
  })

  it('starts locked on first render when a PIN exists without flashing private data', async () => {
    const today = getTodayStr()
    const record = await createPinRecord('1234')
    await db.settings.bulkPut([
      { key: 'name', value: 'SecretUser' },
      { key: 'currency', value: '₹' },
      { key: 'cycleDay', value: 1 },
      { key: 'setupComplete', value: true },
      { key: 'pin', value: record }
    ])
    await db.cycles.add({ startDate: `${today.slice(0, 7)}-01`, income: 4000000, extras: [] })

    render(<App />)

    // First synchronous render must NOT expose private data
    expect(screen.queryByText(/SecretUser/)).toBeNull()
    expect(screen.queryByText(/40,000/)).toBeNull()

    await waitFor(() => {
      expect(screen.getByText('Enter PIN')).toBeTruthy()
    })
    expect(screen.queryByText(/SecretUser/)).toBeNull()
    expect(screen.queryByText(/40,000/)).toBeNull()
  })

  it('restoring a backup keeps the existing PIN', async () => {
    const record = await createPinRecord('9876')
    await db.settings.bulkPut([
      { key: 'name', value: 'Alice' },
      { key: 'setupComplete', value: true },
      { key: 'pin', value: record }
    ])
    await db.cycles.add({ startDate: '2026-10-01', income: 100000, extras: [] })

    const blob = await exportJson()
    const text = await blob.text()

    // Sanity check: exported backup does not include pin
    expect(JSON.parse(text).settings.some(s => s.key === 'pin')).toBe(false)

    // Restore backup while PIN is set
    await importJson({ size: text.length, text: async () => text })

    const storedPin = await db.settings.get('pin')
    expect(storedPin).toBeDefined()
    expect(storedPin.value).toEqual(record)
  })
})
