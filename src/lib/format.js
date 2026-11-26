function normalizeCurrencyCode(currencyCode) {
  return currencyCode === '₹' ? 'INR' : currencyCode
}

export function getCurrencyFractions(currencyCode) {
  const resolved = normalizeCurrencyCode(currencyCode)
  try {
    const fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: resolved })
    return fmt.resolvedOptions().maximumFractionDigits
  } catch (e) {
    return 2 // fallback for custom symbols
  }
}

export function toMinorUnits(amountStr, currencyCode = 'INR') {
  if (amountStr === null || amountStr === undefined || amountStr === '') return 0
  const num = Number(amountStr)
  if (Number.isNaN(num)) return 0
  const decimals = getCurrencyFractions(currencyCode)
  return Math.round(num * Math.pow(10, decimals))
}

// Keep toPaise for backwards compatibility during migration/tests if needed
export const toPaise = (amount) => toMinorUnits(amount, 'INR')

export function toMajorUnits(minorUnits, currencyCode = 'INR') {
  const decimals = getCurrencyFractions(currencyCode)
  return minorUnits / Math.pow(10, decimals)
}

export function formatMoney(minorUnits, currencyCode = 'INR') {
  if (typeof minorUnits !== 'number' || Number.isNaN(minorUnits)) {
    minorUnits = 0
  }
  const resolved = normalizeCurrencyCode(currencyCode)
  const major = toMajorUnits(minorUnits, resolved)
  
  let isIso = true
  try {
    Intl.NumberFormat('en-US', { style: 'currency', currency: resolved })
  } catch (e) {
    isIso = false
  }

  if (!isIso) {
    const formatter = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: major % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })
    return `${currencyCode} ${formatter.format(major)}`
  }

  const locale = resolved === 'INR' ? 'en-IN' : 'en-US'
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: resolved,
    minimumFractionDigits: major % 1 === 0 ? 0 : getCurrencyFractions(resolved),
    maximumFractionDigits: getCurrencyFractions(resolved),
  })
  
  return formatter.format(major)
}

export function formatMoneyNoDecimals(minorUnits, currencyCode = 'INR') {
  if (typeof minorUnits !== 'number' || Number.isNaN(minorUnits)) {
    minorUnits = 0
  }
  const resolved = normalizeCurrencyCode(currencyCode)
  const major = Math.round(toMajorUnits(minorUnits, resolved))
  
  let isIso = true
  try {
    Intl.NumberFormat('en-US', { style: 'currency', currency: resolved })
  } catch (e) {
    isIso = false
  }

  if (!isIso) {
    const formatter = new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 0,
    })
    return `${currencyCode} ${formatter.format(major)}`
  }

  const locale = resolved === 'INR' ? 'en-IN' : 'en-US'
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: resolved,
    maximumFractionDigits: 0,
  })
  
  return formatter.format(major)
}

export function parseLocalDate(dateStr) {
  if (!dateStr) return new Date()
  if (dateStr instanceof Date) return dateStr
  const datePart = String(dateStr).split(/[T ]/)[0]
  const parts = datePart.split('-').map(Number)
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return new Date(parts[0], parts[1] - 1, parts[2])
  }
  const fallback = new Date(dateStr)
  return isNaN(fallback.getTime()) ? new Date() : fallback
}

export function getTimeGreeting(now = new Date()) {
  const hour = now.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function getTodayStr() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatDate(dateStr) {
  if (!dateStr) return ''
  const date = parseLocalDate(dateStr)
  return new Intl.DateTimeFormat('en-US', { 
    month: 'short', 
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
  }).format(date)
}

export function formatRelativeDay(dateStr) {
  const today = getTodayStr()
  
  const d = parseLocalDate(dateStr)
  const t = parseLocalDate(today)
  
  const diffTime = t.getTime() - d.getTime()
  const diffDays = Math.round(diffTime / (1000 * 3600 * 24))
  
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  return formatDate(dateStr)
}

export function isValidDateString(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return false
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  if (y < 100) dt.setFullYear(y)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}


