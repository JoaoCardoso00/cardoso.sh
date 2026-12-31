import { toggleTheme } from '#/lib/theme'

export function ThemeToggle({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      className="relative flex h-6.5 w-6.5 shrink-0 cursor-pointer items-center justify-end text-muted transition-[color,scale] duration-150 ease-out hover:text-fg active:scale-[0.97]"
    >
      {/* Meets the 48px touch minimum without enlarging the visible control. */}
      <span
        aria-hidden
        className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
      />
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
        <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.2" />
        <path d="M8 1A7 7 0 0 1 8 15Z" fill="currentColor" />
      </svg>
    </button>
  )
}
