import { useState, useEffect, useMemo } from 'react'
import { db } from '../lib/db'
import {
  suggestNextStartDate,
  addDays,
  validateAmount,
  getLargeAmountConfirmationMessage
} from '../lib/cycle'
import { getTodayStr, formatMoney, toMinorUnits, toMajorUnits, isValidDateString, formatDate } from '../lib/format'
import { BottomSheet } from './layout/BottomSheet'
import { Input } from './ui/Input'
import { Button } from './ui/Button'
import { ConfirmDialog } from './ui/ConfirmDialog'

export function StartCycleSheet({ isOpen, onClose, sortedCycles, cycleDay, currency }) {
  const today = getTodayStr()
  const [newCycleDate, setNewCycleDate] = useState('')
  const [newCycleIncome, setNewCycleIncome] = useState('')
  const [confirmMessage, setConfirmMessage] = useState(null)

  useEffect(() => {
    if (isOpen) {
      setNewCycleDate(suggestNextStartDate(cycleDay, today))
      setNewCycleIncome('')
      setConfirmMessage(null)
    }
  }, [isOpen, cycleDay, today])

  const latest = sortedCycles.length > 0 ? sortedCycles[sortedCycles.length - 1] : null

  const newCycleRange = useMemo(() => {
    const min = latest ? addDays(latest.startDate, 1) : '2000-01-01'
    const max = addDays(today, 7)
    return { min, max }
  }, [latest, today])

  const dateValidation = useMemo(() => {
    if (!isValidDateString(newCycleDate)) return { valid: false, error: 'Enter a valid date.' }
    if (newCycleDate < '2000-01-01') return { valid: false, error: 'Start date cannot be before 2000.' }
    if (newCycleDate > newCycleRange.max) return { valid: false, error: 'Start date cannot be more than 7 days in the future.' }
    if (latest && newCycleDate <= latest.startDate) {
      return {
        valid: false,
        error: `Start date must be after ${formatDate(latest.startDate)} (the previous cycle starts on ${formatDate(latest.startDate)}).`
      }
    }
    return { valid: true, error: null }
  }, [newCycleDate, newCycleRange.max, latest])

  const incomeValidation = useMemo(() => {
    if (!newCycleIncome || newCycleIncome.trim() === '') return { valid: false, error: 'Enter the amount received.' }
    const inc = toMinorUnits(newCycleIncome, currency)
    return validateAmount(inc, currency)
  }, [newCycleIncome, currency])

  const doSave = async () => {
    const inc = toMinorUnits(newCycleIncome, currency)
    await db.cycles.add({
      startDate: newCycleDate,
      income: inc,
      extras: [],
      createdAt: Date.now()
    })
    setConfirmMessage(null)
    onClose()
  }

  const handleSubmit = async () => {
    if (!dateValidation.valid || !incomeValidation.valid) return
    const inc = toMinorUnits(newCycleIncome, currency)
    const message = getLargeAmountConfirmationMessage(inc, latest?.income || 0, currency)
    if (message) {
      setConfirmMessage(message)
    } else {
      await doSave()
    }
  }

  return (
    <>
      <BottomSheet isOpen={isOpen} onClose={onClose}>
        <h3 className="font-serif text-2xl text-navy dark:text-gold mb-6">Start new cycle</h3>
        <div className="flex flex-col gap-6">
          <Input
            label="Start Date"
            type="date"
            min={newCycleRange.min}
            max={newCycleRange.max}
            value={newCycleDate}
            onChange={e => setNewCycleDate(e.target.value)}
            error={dateValidation.valid ? undefined : dateValidation.error}
          />
          <div>
            <Input
              label="Amount Received"
              type="number"
              placeholder="0"
              value={newCycleIncome}
              onChange={e => setNewCycleIncome(e.target.value)}
              error={newCycleIncome ? (incomeValidation.valid ? undefined : incomeValidation.error) : undefined}
            />
            {latest && latest.income > 0 && (
              <button
                type="button"
                onClick={() => setNewCycleIncome(toMajorUnits(latest.income, currency).toString())}
                className="text-xs text-navy/60 dark:text-gold/80 mt-2 text-left w-full hover:underline"
              >
                Use previous amount: {formatMoney(latest.income, currency)}
              </button>
            )}
          </div>
          <div>
            <Button
              onClick={handleSubmit}
              disabled={!dateValidation.valid || !incomeValidation.valid}
              className="w-full mt-2"
            >
              Start Cycle
            </Button>
            {!dateValidation.valid && (
              <p className="text-xs text-terracotta text-center mt-2">{dateValidation.error}</p>
            )}
            {dateValidation.valid && !incomeValidation.valid && (
              <p className="text-xs text-navy/60 dark:text-silver-muted text-center mt-2">{incomeValidation.error}</p>
            )}
          </div>
        </div>
      </BottomSheet>

      <ConfirmDialog
        isOpen={!!confirmMessage}
        title="Confirm amount"
        description={confirmMessage}
        confirmText="Yes, save"
        onConfirm={doSave}
        onCancel={() => setConfirmMessage(null)}
      />
    </>
  )
}
