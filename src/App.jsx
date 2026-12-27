import { useState, useEffect } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useTheme } from './hooks/useTheme'
import { useSettings } from './hooks/useSettings'
import { usePinLock } from './hooks/usePinLock'
import { PageTransition } from './components/layout/PageTransition'
import { BottomNav } from './components/layout/BottomNav'
import { Setup } from './screens/Setup'
import { seedDevData } from './lib/seed'
import { Home } from './screens/Home'
import { Cycles } from './screens/Cycles'
import { History } from './screens/History'
import { Settings } from './screens/Settings'
import { PinLockScreen } from './components/PinLockScreen'
import { PwaReloadToast } from './components/PwaReloadToast'

// A simple hash router hook
const VALID_TABS = new Set(['home', 'cycles', 'history', 'settings'])

function resolveTab(rawHash) {
  const tab = rawHash.replace(/^#/, '')
  return VALID_TABS.has(tab) ? tab : 'home'
}

function useHashRouter() {
  const [hash, setHash] = useState(() => resolveTab(window.location.hash))

  useEffect(() => {
    const onHashChange = () => {
      setHash(resolveTab(window.location.hash))
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const navigate = (newHash) => {
    window.location.hash = newHash
  }

  return [hash, navigate]
}

function App() {
  const [activeTab, setActiveTab] = useHashRouter()
  useTheme()
  const { loading, settings } = useSettings()
  const { isLocked, pinLoading, unlock } = usePinLock()

  if (loading || pinLoading) {
    return <div className="min-h-screen bg-cream dark:bg-navy" />
  }

  if (import.meta.env.DEV && import.meta.env.VITE_SEED === 'true') {
    seedDevData()
  }

  if (!settings.setupComplete) {
    return (
      <div className="mx-auto w-full max-w-[480px] h-[100vh] h-[100dvh] overflow-y-auto overflow-x-hidden relative border-x border-navy/5 dark:border-gold/10 flex flex-col bg-cream dark:bg-navy text-navy dark:text-cream transition-colors duration-300 transform-gpu">
        <Setup onComplete={() => setActiveTab('home')} />
      </div>
    )
  }

  if (isLocked) {
    return (
      <div className="mx-auto w-full max-w-[480px] h-[100vh] h-[100dvh] overflow-hidden relative border-x border-navy/5 dark:border-gold/10 flex flex-col bg-cream dark:bg-navy text-navy dark:text-cream transition-colors duration-300 transform-gpu">
        <PwaReloadToast />
        <PinLockScreen onUnlock={unlock} />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[480px] h-[100vh] h-[100dvh] overflow-hidden relative border-x border-navy/5 dark:border-gold/10 flex flex-col bg-cream dark:bg-navy text-navy dark:text-cream transition-colors duration-300 transform-gpu">
      <PwaReloadToast />
      <main className="flex-1 overflow-y-auto overflow-x-hidden relative pb-32">
        <AnimatePresence mode="wait">
          {activeTab === 'home' && <Home key="home" />}
          {activeTab === 'cycles' && <Cycles key="cycles" />}
          {activeTab === 'history' && <History key="history" />}
          {activeTab === 'settings' && <Settings key="settings" />}
        </AnimatePresence>
      </main>
      
      <BottomNav activeTab={activeTab} onTabChange={setActiveTab} />
    </div>
  )
}

export default App
