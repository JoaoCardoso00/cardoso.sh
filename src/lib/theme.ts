type Theme = 'light' | 'dark'

export function toggleTheme() {
  const root = document.documentElement
  const next: Theme = root.dataset.theme === 'light' ? 'dark' : 'light'
  const apply = () => {
    root.dataset.theme = next
    localStorage.setItem('theme', next)
  }

  // The page crossfade is the feedback, so the icon itself stays still. The
  // river changes its own water instead, and a crossfade would freeze it.
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.querySelector('[data-river="on"]')
  if (still || !document.startViewTransition) apply()
  else document.startViewTransition(apply)
}
