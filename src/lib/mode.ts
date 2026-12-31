import { useSyncExternalStore } from 'react'
import { useNavigate } from '@tanstack/react-router'

// The home page has two modes over the same content: the river, and the plain
// page. The server always renders both, and `data-mode` on the root element
// picks one before the first paint (see the boot script in `__root.tsx`).
// Without JavaScript there is no `data-mode`, and the plain page shows.
export type Mode = 'river' | 'plain'

// Addresses that always open one mode, for sharing. They look like ordinary
// pages on purpose, and leave the visitor's own choice alone.
export const LINKS: Record<string, Mode> = { about: 'plain', river: 'river' }

export const linkedMode = (pathname: string): Mode | undefined => LINKS[pathname.split('/').filter(Boolean).pop() ?? '']

const listeners = new Set<() => void>()

const read = (): Mode => (document.documentElement.dataset.mode === 'river' ? 'river' : 'plain')

export function setMode(mode: Mode, remember = true) {
  document.documentElement.dataset.mode = mode
  if (remember) localStorage.setItem('mode', mode)
  for (const listener of listeners) listener()
}

export function useMode() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    read,
    (): Mode => 'plain',
  )
}

// For the visitor's own choice. It outranks the address, so `/about` and
// `/river` make way for `/`, and a reload keeps what was chosen.
export function useChooseMode() {
  const navigate = useNavigate()
  return (mode: Mode) => {
    setMode(mode)
    if (linkedMode(location.pathname)) navigate({ to: '/{-$locale}', params: true, replace: true, resetScroll: false })
  }
}
