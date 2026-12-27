import { useState, useEffect, useRef } from 'react'
import { PageTransition } from '../components/layout/PageTransition'
import { db } from '../lib/db'
import { DEFAULT_CATEGORIES, saveCategory, renameCategory, deleteCategoryAndReassign } from '../lib/categories'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { BottomSheet } from '../components/layout/BottomSheet'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { useLiveQuery } from 'dexie-react-hooks'
import { exportJson, importJson, exportCsv, exportEncryptedJson, importEncryptedJson, getBackupReminderStatus, getBackupDaysAgo, detectBackupType } from '../lib/backup'
import { getTodayStr, toMajorUnits, toMinorUnits } from '../lib/format'
import { CURRENCY_PRESETS } from '../lib/constants'
import { CurrencyPickerSheet } from '../components/CurrencyPickerSheet'
import { PayDayPickerSheet } from '../components/PayDayPickerSheet'
import { useTheme } from '../hooks/useTheme'
import { Chip } from '../components/ui/Chip'
import { validatePin, createPinRecord } from '../lib/pinAuth'
import { EditIcon, TrashIcon } from '../components/icons'

export function Settings() {
  const settingsArr = useLiveQuery(() => db.settings.toArray())
  const expenses = useLiveQuery(() => db.expenses.toArray())

  // --- categories ---
  const [categories, setCategories] = useState([])
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [editName, setEditName] = useState('')
  const [editEmoji, setEditEmoji] = useState('✨')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [reassignTo, setReassignTo] = useState('other')
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [isResetOpen, setIsResetOpen] = useState(false)

  // --- profile ---
  const [name, setName] = useState('')
  const [currency, setCurrency] = useState('₹')
  const [customCurrency, setCustomCurrency] = useState('')
  const [isCurrencyPickerOpen, setIsCurrencyPickerOpen] = useState(false)
  const [cycleDay, setCycleDay] = useState(22)
  const [isPayDayPickerOpen, setIsPayDayPickerOpen] = useState(false)
  const [theme, setTheme] = useTheme()

  // --- preferences ---
  const [lowBalanceStr, setLowBalanceStr] = useState('')
  const [lowBalanceSaved, setLowBalanceSaved] = useState(false)
  const [openingSavingsStr, setOpeningSavingsStr] = useState('')

  // --- PIN ---
  const [currentPin, setCurrentPin] = useState('') // what's stored
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [pinMode, setPinMode] = useState('view') // 'view' | 'set' | 'change'

  // --- backup ---
  const [isBackupOpen, setIsBackupOpen] = useState(false)
  const [backupWithPassword, setBackupWithPassword] = useState(true)
  const [backupPass, setBackupPass] = useState('')
  const [backupConfirmPass, setBackupConfirmPass] = useState('')

  const [isRestoreConfirmOpen, setIsRestoreConfirmOpen] = useState(false)
  const [isRestorePasswordOpen, setIsRestorePasswordOpen] = useState(false)
  const [restorePassword, setRestorePassword] = useState('')
  const [pendingRestoreFile, setPendingRestoreFile] = useState(null)
  const restoreFileInputRef = useRef(null)

  // In-app feedback and inline error states (replacing alert())
  const [feedback, setFeedback] = useState(null) // { type: 'success' | 'error', message: string } | null
  const [catError, setCatError] = useState(null)
  const [savingsError, setSavingsError] = useState(null)
  const [pinError, setPinError] = useState(null)
  const [backupError, setBackupError] = useState(null)
  const [restoreError, setRestoreError] = useState(null)

  useEffect(() => {
    if (settingsArr) {
      const catSetting = settingsArr.find(s => s.key === 'categories')
      setCategories(catSetting?.value || DEFAULT_CATEGORIES)

      const pinSett = settingsArr.find(s => s.key === 'pin')
      setCurrentPin(pinSett?.value || '')

      const nameSett = settingsArr.find(s => s.key === 'name')
      setName(nameSett?.value || '')

      const currSett = settingsArr.find(s => s.key === 'currency')
      const curr = currSett?.value || '₹'
      if (CURRENCY_PRESETS.includes(curr)) {
        setCurrency(curr)
        setCustomCurrency('')
      } else {
        setCurrency('')
        setCustomCurrency(curr)
      }

      const lbSetting = settingsArr.find(s => s.key === 'lowBalanceWarning')
      setLowBalanceStr(lbSetting?.value ? toMajorUnits(lbSetting.value, curr).toString() : '')

      const cdSett = settingsArr.find(s => s.key === 'cycleDay')
      setCycleDay(cdSett?.value ?? 22)

      const osSett = settingsArr.find(s => s.key === 'openingSavings')
      setOpeningSavingsStr(osSett?.value ? toMajorUnits(osSett.value, curr).toString() : '')
    }
  }, [settingsArr])

  // ---------- Profile ----------
  const handleSaveName = async () => {
    await db.settings.put({ key: 'name', value: name.trim() })
  }
  const handleSaveCurrency = async (val) => {
    await db.settings.put({ key: 'currency', value: val })
  }
  const handleSaveCycleDay = async (newValue) => {
    const val = newValue === 'last' ? 'last' : parseInt(newValue)
    if (val !== 'last' && (isNaN(val) || val < 1 || val > 31)) {
      setFeedback({ type: 'error', message: 'Pay day must be 1–31 or "Last day".' })
      return
    }
    await db.settings.put({ key: 'cycleDay', value: val })
  }

  // ---------- Categories ----------
  const handleOpenAdd = () => {
    setEditTarget(null); setEditName(''); setEditEmoji('✨'); setCatError(null); setIsEditOpen(true)
  }
  const handleOpenEdit = (cat) => {
    if (cat.id === 'other') return
    setEditTarget(cat); setEditName(cat.name); setEditEmoji(cat.emoji); setCatError(null); setIsEditOpen(true)
  }
  const handleSaveCategory = async () => {
    try {
      setCatError(null)
      if (editTarget) {
        const newCats = renameCategory(editTarget.id, editName, editEmoji, categories)
        await db.settings.put({ key: 'categories', value: newCats })
      } else {
        const result = saveCategory(editName, editEmoji, categories)
        if (result.updatedCategories !== categories) {
          await db.settings.put({ key: 'categories', value: result.updatedCategories })
        }
      }
      setIsEditOpen(false)
    } catch (e) { setCatError(e.message) }
  }
  const handleDeleteRequest = (cat) => {
    if (cat.id === 'other') return
    setDeleteTarget(cat); setReassignTo('other'); setIsDeleteOpen(true)
  }
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    const id = deleteTarget.id
    const hasExpenses = expenses?.some(e => e.categoryId === id)
    let finalCategories = categories
    if (hasExpenses) {
      const result = deleteCategoryAndReassign(id, reassignTo, categories, expenses)
      finalCategories = result.updatedCategories
      const modified = result.updatedExpenses.filter((e, i) => e !== expenses[i])
      if (modified.length > 0) await db.expenses.bulkPut(modified)
    } else {
      finalCategories = categories.filter(c => c.id !== id)
    }
    await db.settings.put({ key: 'categories', value: finalCategories })
    setIsDeleteOpen(false); setDeleteTarget(null)
  }

  // ---------- Low Balance ----------
  const handleSaveLowBalance = async () => {
    const activeCurrency = customCurrency || currency || '₹'
    if (!lowBalanceStr) { await db.settings.put({ key: 'lowBalanceWarning', value: null }); setLowBalanceSaved(true); return }
    const val = parseFloat(lowBalanceStr)
    if (isNaN(val) || val < 0) return
    await db.settings.put({ key: 'lowBalanceWarning', value: toMinorUnits(lowBalanceStr, activeCurrency) })
    setLowBalanceSaved(true)
  }

  // ---------- Opening Savings ----------
  const handleSaveOpeningSavings = async () => {
    const activeCurrency = customCurrency || currency || '₹'
    if (!openingSavingsStr || openingSavingsStr === '0') {
      await db.settings.put({ key: 'openingSavings', value: 0 })
      return
    }
    const val = parseFloat(openingSavingsStr)
    if (isNaN(val) || val < 0) { 
      setSavingsError('Opening savings must be a non-negative number.')
      return 
    }
    await db.settings.put({ key: 'openingSavings', value: toMinorUnits(openingSavingsStr, activeCurrency) })
  }

  // ---------- PIN ----------
  const handleSavePin = async () => {
    setPinError(null)
    if (!validatePin(newPin)) { 
      setPinError('PIN must be exactly 4 digits.')
      return 
    }
    if (newPin !== confirmPin) { 
      setPinError('PINs do not match.')
      return 
    }
    // Store a PBKDF2-hashed record — never the plain PIN
    const record = await createPinRecord(newPin)
    await db.settings.put({ key: 'pin', value: record })
    await db.settings.put({ key: 'pinLockout', value: { attempts: 0, lockedUntil: null } })
    setNewPin(''); setConfirmPin(''); setPinMode('view')
  }
  const handleRemovePin = async () => {
    await db.settings.put({ key: 'pin', value: null })
    await db.settings.put({ key: 'pinLockout', value: { attempts: 0, lockedUntil: null } })
    setNewPin(''); setConfirmPin(''); setPinMode('view')
  }

  // ---------- Backup ----------
  const handleDoBackup = async () => {
    setBackupError(null)
    if (backupWithPassword) {
      if (!backupPass) { 
        setBackupError('Please enter a password.')
        return 
      }
      if (backupPass !== backupConfirmPass) { 
        setBackupError('Passwords do not match.')
        return 
      }
      try {
        const blob = await exportEncryptedJson(backupPass)
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `paylo-encrypted-backup-${getTodayStr()}.bin`
        a.click()
        URL.revokeObjectURL(url)
        setBackupPass('')
        setBackupConfirmPass('')
        setIsBackupOpen(false)
        setFeedback({ type: 'success', message: 'Encrypted backup downloaded.' })
      } catch (e) { setBackupError('Encryption failed: ' + e.message) }
    } else {
      try {
        const blob = await exportJson()
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `paylo-backup-${getTodayStr()}.json`
        a.click()
        URL.revokeObjectURL(url)
        setIsBackupOpen(false)
        setFeedback({ type: 'success', message: 'Unencrypted backup downloaded.' })
      } catch (e) { setBackupError('Export failed: ' + e.message) }
    }
  }

  const handleRestoreFileSelected = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    try {
      const detection = await detectBackupType(file)
      if (detection.type === 'plain') {
        await importJson(file)
        setFeedback({ type: 'success', message: 'Backup restored successfully!' })
      } else if (detection.type === 'encrypted') {
        setPendingRestoreFile(file)
        setRestorePassword('')
        setRestoreError(null)
        setIsRestorePasswordOpen(true)
      }
    } catch (err) {
      setFeedback({ type: 'error', message: 'Restore failed: ' + err.message })
    } finally {
      e.target.value = ''
    }
  }

  const handleConfirmRestorePassword = async () => {
    if (!restorePassword) {
      setRestoreError('Please enter your backup password.')
      return
    }
    try {
      await importEncryptedJson(pendingRestoreFile, restorePassword)
      setFeedback({ type: 'success', message: 'Encrypted backup restored successfully!' })
      setIsRestorePasswordOpen(false)
      setPendingRestoreFile(null)
      setRestorePassword('')
      setRestoreError(null)
    } catch (err) {
      setRestoreError('Restore failed: ' + err.message)
    }
  }

  const handleExportCsv = async () => {
    try {
      const blob = await exportCsv()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `paylo-expenses-${getTodayStr()}.csv`
      a.click()
      URL.revokeObjectURL(url)
      setFeedback({ type: 'success', message: 'Spreadsheet exported.' })
    } catch (e) { setFeedback({ type: 'error', message: 'Export failed: ' + e.message }) }
  }

  const handleConfirmReset = async () => {
    await Promise.all([db.settings.clear(), db.cycles.clear(), db.expenses.clear()])
    localStorage.removeItem('theme')
  }

  if (!settingsArr) return null

  const hasPin = !!currentPin
  const displayCurrency = customCurrency || currency

  return (
    <PageTransition className="pb-[calc(7rem+env(safe-area-inset-bottom))] p-6">
      <header className="mb-8">
        <h1 className="font-serif text-3xl text-navy dark:text-gold mb-2">Settings</h1>
      </header>

      {feedback && (
        <div 
          className={`p-4 rounded-xl mb-6 text-sm flex items-center justify-between ${
            feedback.type === 'error' 
              ? 'bg-terracotta/10 border border-terracotta/20 text-terracotta' 
              : 'bg-teal/10 border border-teal/20 text-teal dark:text-cream'
          }`}
        >
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="text-xs font-bold px-2 py-1 hover:opacity-75" aria-label="Dismiss feedback">✕</button>
        </div>
      )}

      {/* ── Profile ─────────────────────────────────── */}
      <section className="mb-10">
        <h2 className="font-serif text-xl text-navy dark:text-cream mb-4">Profile</h2>
        <div className="bg-cream-surface dark:bg-navy-surface p-4 rounded-xl border border-navy/5 dark:border-gold/5 flex flex-col gap-6">

          {/* Name */}
          <div>
            <label className="text-sm font-medium text-navy/80 dark:text-cream block mb-1">Your Name</label>
            <Input
              placeholder="Your name"
              value={name}
              onChange={e => setName(e.target.value)}
              onBlur={handleSaveName}
            />
          </div>

          {/* Currency */}
          <div className="pt-4 border-t border-navy/10 dark:border-gold/10">
            <label className="text-sm font-medium text-navy/80 dark:text-cream block mb-1">Currency Symbol</label>
            <p className="text-xs text-navy/60 dark:text-silver-muted mb-2">
              Changes the symbol displayed. <span className="font-medium text-terracotta">Existing amounts are NOT converted.</span>
            </p>
            <button
              className="w-full bg-transparent border-b border-gold/30 dark:border-gold/30 focus:border-gold dark:focus:border-gold py-2 text-left font-sans text-lg text-navy dark:text-cream focus:outline-none transition-colors"
              onClick={() => setIsCurrencyPickerOpen(true)}
            >
              {displayCurrency}
            </button>
          </div>

          {/* Pay Day */}
          <div className="pt-4 border-t border-navy/10 dark:border-gold/10">
            <label className="text-sm font-medium text-navy/80 dark:text-cream block mb-1">Pay Day</label>
            <p className="text-xs text-navy/60 dark:text-silver-muted mb-2">The day each new cycle starts.</p>
            <button
              className="w-full bg-transparent border-b border-gold/30 dark:border-gold/30 focus:border-gold dark:focus:border-gold py-2 text-left font-sans text-lg text-navy dark:text-cream focus:outline-none transition-colors"
              onClick={() => setIsPayDayPickerOpen(true)}
            >
              {cycleDay === 'last' ? 'Last day of the month' : cycleDay}
            </button>
          </div>

          {/* Theme */}
          <div className="pt-4 border-t border-navy/10 dark:border-gold/10">
            <label className="text-sm font-medium text-navy/80 dark:text-cream block mb-2">Appearance</label>
            <div className="flex gap-2 flex-wrap">
              <Chip label="System" selected={theme === 'system'} onClick={() => setTheme('system')} />
              <Chip label="Light" selected={theme === 'light'} onClick={() => setTheme('light')} />
              <Chip label="Dark" selected={theme === 'dark'} onClick={() => setTheme('dark')} />
            </div>
            <p className="text-xs text-navy/50 dark:text-silver-muted mt-2">System follows your device setting.</p>
          </div>
        </div>
      </section>

      {/* ── Categories ──────────────────────────────── */}
      <section className="mb-10 pt-8 border-t border-navy/10 dark:border-gold/10">
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-serif text-xl text-navy dark:text-cream">Categories</h2>
          <button
            onClick={handleOpenAdd}
            className="text-sm font-medium text-navy/60 dark:text-gold/80 hover:text-navy dark:hover:text-gold transition-colors"
          >
            + Add New
          </button>
        </div>
        <div className="flex flex-col gap-2">
          {categories.map(cat => (
            <div
              key={cat.id}
              className="flex justify-between items-center bg-cream-surface dark:bg-navy-surface p-4 rounded-xl border border-navy/5 dark:border-gold/5"
            >
              <div className="flex items-center gap-3">
                <span className="text-xl">{cat.emoji}</span>
                <span className="font-medium text-navy dark:text-cream">{cat.name}</span>
              </div>
              {cat.id !== 'other' && (
                <div className="flex -mr-2">
                  <button onClick={() => handleOpenEdit(cat)} className="w-11 h-11 flex items-center justify-center text-navy/60 hover:text-navy dark:text-silver-muted dark:hover:text-gold" aria-label="Edit category"><EditIcon className="w-5 h-5" /></button>
                  <button onClick={() => handleDeleteRequest(cat)} className="w-11 h-11 flex items-center justify-center text-terracotta dark:text-terracotta-light hover:text-terracotta-dark dark:hover:text-terracotta" aria-label="Delete category"><TrashIcon className="w-5 h-5" /></button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ── Data & Backup ───────────────────────────── */}
      <section className="mb-10 pt-8 border-t border-navy/10 dark:border-gold/10">
        <h2 className="font-serif text-xl text-navy dark:text-cream mb-4">Data &amp; Backup</h2>

        <div className="mb-4 text-sm text-navy/70 dark:text-silver-muted">
          <p className="font-medium text-navy dark:text-cream mb-1">Your data stays strictly on this device.</p>
          <p className="mb-2">There are no accounts, no cloud backend, and no analytics. To prevent data loss (e.g. if you clear browser data), please export backups regularly.</p>
          <p>
            {(() => {
              const lbSetting = settingsArr.find(s => s.key === 'lastBackup')
              const status = getBackupReminderStatus(lbSetting?.value ?? null)
              if (status === 'never') return "You haven't backed up your data yet. We recommend exporting a backup."
              if (status === 'today') return 'Last backup: Today'
              if (status === 'yesterday') return 'Last backup: Yesterday'
              if (status === 'overdue') {
                const daysAgo = getBackupDaysAgo(lbSetting?.value)
                return <span className="text-terracotta font-medium">Last backup: {daysAgo} days ago. It's been a while — back up soon!</span>
              }
              return `Last backup: ${status}`
            })()}
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {/* 1. Back up */}
          <Button
            variant="ghost"
            className="w-full justify-start bg-cream-surface dark:bg-navy-surface border border-navy/5 dark:border-gold/5"
            onClick={() => setIsBackupOpen(true)}
          >
            Back up
          </Button>

          {/* 2. Restore */}
          <Button
            variant="ghost"
            className="w-full justify-start bg-cream-surface dark:bg-navy-surface border border-navy/5 dark:border-gold/5"
            onClick={() => setIsRestoreConfirmOpen(true)}
          >
            Restore
          </Button>

          {/* 3. Export to spreadsheet (CSV) */}
          <div>
            <Button
              variant="ghost"
              className="w-full justify-start bg-cream-surface dark:bg-navy-surface border border-navy/5 dark:border-gold/5"
              onClick={handleExportCsv}
            >
              Export to spreadsheet (CSV)
            </Button>
            <p className="text-xs text-navy/60 dark:text-silver-muted mt-1 px-1">
              Note: Spreadsheet files cannot be restored into Paylo.
            </p>
          </div>
        </div>
      </section>

      {/* ── Preferences ─────────────────────────────── */}
      <section className="mb-10 pt-8 border-t border-navy/10 dark:border-gold/10">
        <h2 className="font-serif text-xl text-navy dark:text-cream mb-4">Preferences</h2>
        <div className="bg-cream-surface dark:bg-navy-surface p-4 rounded-xl border border-navy/5 dark:border-gold/5 flex flex-col gap-6">

          {/* Low Balance Warning */}
          <div>
            <label className="text-sm font-medium text-navy/80 dark:text-cream block mb-1">Low Balance Warning</label>
            <p className="text-xs text-navy/60 dark:text-silver-muted mb-2">Show a warning on Home when remaining budget falls below this amount.</p>
            <Input type="number" placeholder="0" value={lowBalanceStr} onChange={e => { setLowBalanceStr(e.target.value); setLowBalanceSaved(false) }} onBlur={handleSaveLowBalance} />
            {lowBalanceSaved && <p className="text-xs text-teal-dark dark:text-teal-light mt-1">Saved</p>}
          </div>

          {/* Opening Savings */}
          <div className="pt-4 border-t border-navy/10 dark:border-gold/10">
            <label className="text-sm font-medium text-navy/80 dark:text-cream block mb-1">Opening Savings</label>
            <p className="text-xs text-navy/60 dark:text-silver-muted mb-2">
              Money you had saved <span className="font-medium">before</span> you started using this app. Added to your savings total from the beginning.
            </p>
            <Input 
              type="number" 
              placeholder="0" 
              value={openingSavingsStr} 
              onChange={e => { setOpeningSavingsStr(e.target.value); setSavingsError(null) }} 
              onBlur={handleSaveOpeningSavings} 
              error={savingsError}
            />
          </div>


          <div className="pt-4 border-t border-navy/10 dark:border-gold/10">
            <label className="text-sm font-medium text-navy/80 dark:text-cream block mb-1">App PIN Lock</label>
            <p className="text-xs text-navy/60 dark:text-silver-muted mb-3">
              Require a 4-digit PIN to open the app.{' '}
              <span className="font-medium text-terracotta">This only hides the screen — it does NOT encrypt your data.</span>
            </p>

            {pinMode === 'view' && (
              <div className="flex gap-2 flex-wrap">
                {hasPin ? (
                  <>
                    <Button variant="ghost" className="bg-cream dark:bg-navy border border-navy/10 dark:border-gold/10" onClick={() => setPinMode('change')}>
                      Change PIN
                    </Button>
                    <Button variant="danger" onClick={handleRemovePin}>
                      Remove PIN
                    </Button>
                  </>
                ) : (
                  <Button onClick={() => setPinMode('set')}>Set PIN</Button>
                )}
              </div>
            )}

            {(pinMode === 'set' || pinMode === 'change') && (
              <div className="flex flex-col gap-4">
                <div className="flex gap-2">
                  <Input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={4}
                    placeholder="New PIN"
                    value={newPin}
                    onChange={e => { setNewPin(e.target.value); setPinError(null) }}
                  />
                  <Input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={4}
                    placeholder="Confirm"
                    value={confirmPin}
                    onChange={e => { setConfirmPin(e.target.value); setPinError(null) }}
                  />
                </div>
                {pinError && <p className="text-xs text-terracotta">{pinError}</p>}
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={() => { setPinMode('view'); setNewPin(''); setConfirmPin(''); setPinError(null) }}>Cancel</Button>
                  <Button onClick={handleSavePin} disabled={newPin.length !== 4 || confirmPin.length !== 4}>Save PIN</Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── Danger Zone ─────────────────────────────── */}
      <section className="mb-10 pt-8 border-t border-terracotta/20 dark:border-terracotta/10">
        <h2 className="font-serif text-xl text-terracotta mb-4">Danger Zone</h2>
        <div className="bg-terracotta/5 dark:bg-terracotta/10 rounded-xl p-4 border border-terracotta/20">
          <p className="text-sm text-navy/70 dark:text-silver-muted mb-4">
            Resetting all data will permanently delete everything on this device. Export a backup first.
          </p>
          <Button variant="danger" className="w-full" onClick={() => setIsResetOpen(true)}>
            Reset all data
          </Button>
        </div>
      </section>

      {/* ── Sheets & Dialogs ────────────────────────── */}

      {/* Category edit sheet */}
      <BottomSheet isOpen={isEditOpen} onClose={() => setIsEditOpen(false)}>
        <h3 className="font-serif text-2xl text-navy dark:text-gold mb-6">
          {editTarget ? 'Edit Category' : 'New Category'}
        </h3>
        <div className="flex flex-col gap-6">
          <div className="flex gap-2">
            <div className="w-20">
              <Input label="Emoji" value={editEmoji} onChange={e => { setEditEmoji(e.target.value); setCatError(null) }} maxLength={2} />
            </div>
            <div className="flex-1">
              <Input label="Name" value={editName} onChange={e => { setEditName(e.target.value); setCatError(null) }} maxLength={24} />
            </div>
          </div>
          {catError && <p className="text-xs text-terracotta">{catError}</p>}
          <Button onClick={handleSaveCategory}>Save Category</Button>
        </div>
      </BottomSheet>

      {/* Category delete sheet */}
      <BottomSheet isOpen={isDeleteOpen} onClose={() => setIsDeleteOpen(false)}>
        <h3 className="font-serif text-2xl text-navy dark:text-gold mb-4">Remove Category</h3>
        {deleteTarget && (
          <div className="flex flex-col gap-6">
            <p className="text-sm text-navy/70 dark:text-silver-muted">
              Removing "{deleteTarget.name}". Existing expenses will be moved.
            </p>
            <div className="flex flex-col gap-2">
              <label className="text-sm text-navy/70 dark:text-silver-muted">Move expenses to...</label>
              <select
                value={reassignTo}
                onChange={e => setReassignTo(e.target.value)}
                className="w-full bg-cream-surface dark:bg-navy-surface border border-navy/20 dark:border-gold/30 rounded-xl px-4 py-3 font-sans text-lg text-navy dark:text-cream focus:outline-none"
              >
                {categories.filter(c => c.id !== deleteTarget.id).map(c => (
                  <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>
                ))}
              </select>
            </div>
            <Button onClick={handleConfirmDelete}>Remove &amp; Move Expenses</Button>
          </div>
        )}
      </BottomSheet>

      {/* Back up sheet */}
      <BottomSheet isOpen={isBackupOpen} onClose={() => { setIsBackupOpen(false); setBackupPass(''); setBackupConfirmPass(''); setBackupError(null) }}>
        <h3 className="font-serif text-2xl text-navy dark:text-gold mb-2">Back up</h3>
        <p className="text-xs text-navy/60 dark:text-silver-muted mb-4">Export all your cycles, expenses, and settings to a file.</p>
        
        <div className="flex flex-col gap-5">
          <label className="flex items-center justify-between cursor-pointer py-1 border-b border-navy/10 dark:border-gold/10 pb-3">
            <span className="text-sm font-medium text-navy dark:text-cream">Protect with a password</span>
            <input
              type="checkbox"
              checked={backupWithPassword}
              onChange={e => setBackupWithPassword(e.target.checked)}
              className="accent-gold w-5 h-5 cursor-pointer"
            />
          </label>

          {backupWithPassword ? (
            <>
              <div className="bg-terracotta/10 border border-terracotta/20 rounded-xl p-3 text-xs text-terracotta">
                ⚠️ If you forget this password, your backup cannot be recovered. There is no reset option.
              </div>
              <Input
                label="Password"
                type="password"
                placeholder="Enter a strong password"
                value={backupPass}
                onChange={e => { setBackupPass(e.target.value); setBackupError(null) }}
              />
              <Input
                label="Confirm Password"
                type="password"
                placeholder="Repeat password"
                value={backupConfirmPass}
                onChange={e => { setBackupConfirmPass(e.target.value); setBackupError(null) }}
              />
              {backupError && <p className="text-xs text-terracotta">{backupError}</p>}
              <Button
                disabled={!backupPass || backupPass !== backupConfirmPass}
                onClick={handleDoBackup}
              >
                Download Encrypted Backup
              </Button>
            </>
          ) : (
            <>
              <p className="text-xs text-navy/60 dark:text-silver-muted">
                Creates an unencrypted JSON backup. Anyone with this file can view your transactions.
              </p>
              {backupError && <p className="text-xs text-terracotta">{backupError}</p>}
              <Button onClick={handleDoBackup}>
                Download Backup
              </Button>
            </>
          )}
        </div>
      </BottomSheet>

      {/* Restore Password sheet */}
      <BottomSheet isOpen={isRestorePasswordOpen} onClose={() => { setIsRestorePasswordOpen(false); setPendingRestoreFile(null); setRestorePassword(''); setRestoreError(null) }}>
        <h3 className="font-serif text-2xl text-navy dark:text-gold mb-2">Enter Backup Password</h3>
        <p className="text-xs text-navy/60 dark:text-silver-muted mb-4">
          This backup is encrypted with AES-256-GCM. Enter the password you used during export to decrypt and restore it.
        </p>
        <div className="flex flex-col gap-5">
          <Input
            label="Backup Password"
            type="password"
            placeholder="Password used during export"
            value={restorePassword}
            onChange={e => { setRestorePassword(e.target.value); setRestoreError(null) }}
          />
          {restoreError && <p className="text-xs text-terracotta">{restoreError}</p>}
          <Button
            disabled={!restorePassword}
            onClick={handleConfirmRestorePassword}
          >
            Decrypt &amp; Restore
          </Button>
        </div>
      </BottomSheet>

      {/* Currency picker */}
      <CurrencyPickerSheet
        isOpen={isCurrencyPickerOpen}
        onClose={() => setIsCurrencyPickerOpen(false)}
        onSelect={(val) => {
          if (CURRENCY_PRESETS.includes(val)) {
            setCurrency(val); setCustomCurrency('')
          } else {
            setCurrency(''); setCustomCurrency(val)
          }
          handleSaveCurrency(val)
        }}
      />

      {/* Pay Day picker */}
      <PayDayPickerSheet
        isOpen={isPayDayPickerOpen}
        onClose={() => setIsPayDayPickerOpen(false)}
        selectedDay={cycleDay}
        onSelect={(val) => {
          setCycleDay(val)
          handleSaveCycleDay(val)
        }}
      />

      {/* Reset confirm */}
      <ConfirmDialog
        isOpen={isResetOpen}
        title="Reset all data?"
        description="All your expenses, cycles, categories, and settings will be permanently deleted from this device. Export a backup first."
        confirmText="Yes, delete everything"
        cancelText="Cancel"
        danger={true}
        onConfirm={handleConfirmReset}
        onCancel={() => setIsResetOpen(false)}
      />

      {/* Restore confirm */}
      <ConfirmDialog
        isOpen={isRestoreConfirmOpen}
        title="Replace all data?"
        description="Restoring a backup will permanently replace all your current expenses, cycles, and settings. Are you sure?"
        confirmText="Yes, choose file"
        cancelText="Cancel"
        danger={true}
        onConfirm={() => {
          setIsRestoreConfirmOpen(false)
          restoreFileInputRef.current?.click()
        }}
        onCancel={() => setIsRestoreConfirmOpen(false)}
      />

      <input
        ref={restoreFileInputRef}
        type="file"
        accept=".json,.bin,.enc,application/json,application/octet-stream"
        className="hidden"
        onChange={handleRestoreFileSelected}
      />
    </PageTransition>
  )
}
