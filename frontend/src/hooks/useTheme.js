import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const useThemeStore = create(
  persist(
    (set, get) => ({
      theme: 'light', // 'light', 'dark', 'auto'

      setTheme: (theme) => {
        set({ theme })
        
        // Apply theme to document
        const root = document.documentElement
        if (theme === 'auto') {
          const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches
          root.classList.toggle('dark', isDark)
        } else {
          root.classList.toggle('dark', theme === 'dark')
        }
      },

      toggleTheme: () => {
        const { theme } = get()
        const newTheme = theme === 'light' ? 'dark' : 'light'
        get().setTheme(newTheme)
      },

      // Initialize theme
      init: () => {
        const { theme } = get()
        get().setTheme(theme)
        
        // Listen for system theme changes
        if (theme === 'auto') {
          const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
          const handleChange = (e) => {
            const root = document.documentElement
            root.classList.toggle('dark', e.matches)
          }
          
          mediaQuery.addEventListener('change', handleChange)
          
          // Cleanup function
          return () => mediaQuery.removeEventListener('change', handleChange)
        }
      }
    }),
    {
      name: 'theme-storage',
      partialize: (state) => ({ theme: state.theme }),
    }
  )
)

export const useTheme = () => {
  const store = useThemeStore()
  
  return {
    theme: store.theme,
    setTheme: store.setTheme,
    toggleTheme: store.toggleTheme,
    init: store.init
  }
}