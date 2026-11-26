import { parseLocalDate, formatDate, toMajorUnits, getCurrencyFractions } from './format'
import { resolveCategory } from './categories'

export function groupExpensesByDate(expenses, today) {
  const groups = {}
  expenses.forEach(e => {
    if (!groups[e.date]) groups[e.date] = { date: e.date, total: 0, items: [] }
    groups[e.date].items.push(e)
    groups[e.date].total += e.amount
  })

  // Sort dates descending
  const sortedDates = Object.keys(groups).sort((a, b) => b.localeCompare(a))

  return sortedDates.map(date => {
    let title = date
    if (date === today) title = 'Today'
    else {
      const d = parseLocalDate(date)
      const t = parseLocalDate(today)
      const diffDays = Math.round((t - d) / (1000 * 3600 * 24))
      if (diffDays === 1) title = 'Yesterday'
      else title = formatDate(date)
    }

    // Sort items descending by createdAt
    const items = [...groups[date].items].sort((a, b) => b.createdAt - a.createdAt)

    return {
      date,
      title,
      total: groups[date].total,
      items
    }
  })
}

export function filterExpenses(baseExpenses, filterCat, searchQuery, categories, currency = 'INR') {
  const query = searchQuery.trim().toLowerCase()
  const cleanNumericQuery = query.replace(/,/g, '')
  const decimals = getCurrencyFractions(currency)
  
  return baseExpenses.filter(e => {
    const matchCat = filterCat === 'all' || e.categoryId === filterCat
    if (!matchCat) return false
    
    if (query) {
      const catObj = resolveCategory(e.categoryId, categories)
      const inNote = (e.note || '').toLowerCase().includes(query)
      const inCat = catObj.name.toLowerCase().includes(query)
      const major = toMajorUnits(e.amount, currency)
      const majorStr = String(major)
      const fixedMajorStr = decimals > 0 ? major.toFixed(decimals) : String(Math.round(major))
      const inAmount = cleanNumericQuery.length > 0 && (
        majorStr.includes(cleanNumericQuery) || fixedMajorStr.includes(cleanNumericQuery)
      )
      return inNote || inCat || inAmount
    }
    return true
  })
}
