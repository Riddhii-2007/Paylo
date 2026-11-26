import { useState, useEffect, useRef } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { verifyPin, isLegacyPin, createPinRecord } from '../lib/pinAuth'

export function usePinLock() {
  // Distinguish loading (undefined) from no PIN row (null)
  const pinRow = useLiveQuery(async () => {
    const row = await db.settings.get('pin')
    return row ?? null
  })

  const pinLoading = pinRow === undefined
  const pinValue = pinRow?.value
  // A PIN is considered "set" if it's a hashed record object or a legacy plain string
  const hasPin = !!(pinValue && (typeof pinValue === 'object' || isLegacyPin(pinValue)))

  const [sessionTrusted, setSessionTrusted] = useState(false)
  const prevHasPinRef = useRef(null)

  useEffect(() => {
    if (pinRow === undefined) return

    if (prevHasPinRef.current === null) {
      prevHasPinRef.current = hasPin
      if (!hasPin) {
        setSessionTrusted(true)
      }
    } else if (!prevHasPinRef.current && hasPin) {
      // Setting a PIN in Settings must not instantly lock the current session
      prevHasPinRef.current = true
      setSessionTrusted(true)
    } else if (prevHasPinRef.current && !hasPin) {
      prevHasPinRef.current = false
    }
  }, [pinRow, hasPin])

  useEffect(() => {
    if (!hasPin) return

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        setSessionTrusted(false)
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [hasPin])

  /**
   * Async: verifies the entered PIN against the stored hash (or legacy plain value).
   * On a successful legacy-PIN match, automatically migrates to a hashed record.
   *
   * @param {string} enteredPin
   * @returns {Promise<boolean>}
   */
  const unlock = async (enteredPin) => {
    if (!pinValue) return false

    let correct = false

    if (isLegacyPin(pinValue)) {
      // Legacy plain-text comparison (migrate to hash on success)
      correct = enteredPin === pinValue
      if (correct) {
        setSessionTrusted(true)
        const record = await createPinRecord(enteredPin)
        await db.settings.put({ key: 'pin', value: record })
      }
    } else {
      // Hashed verification
      correct = await verifyPin(enteredPin, pinValue)
    }

    if (correct) {
      setSessionTrusted(true)
      await db.settings.put({ key: 'pinLockout', value: { attempts: 0, lockedUntil: null } })
      return true
    }
    return false
  }

  // Start locked on first render while checking / when a PIN exists (no flash of private data)
  const isLocked = pinLoading ? true : (hasPin && !sessionTrusted)

  return { isLocked, pinLoading, unlock, hasPin }
}
