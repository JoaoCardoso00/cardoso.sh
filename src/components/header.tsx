import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { motion } from 'motion/react'
import type { Locale } from '#/lib/i18n'
import { copy, toParam } from '#/lib/i18n'
import { item, useFontsReady } from '#/lib/motion'
import { LanguageSwitch } from './language-switch'
import { ThemeToggle } from './theme-toggle'

const nameClass = 'text-[17px]/6.5 font-medium tracking-[-0.01em] text-fg'

export function Header({
  locale,
  title,
  action,
}: {
  locale: Locale
  // Set on inner pages, where it takes the place of the name and leads back home.
  title?: string
  // An extra control before the language and the theme.
  action?: ReactNode
}) {
  const t = copy[locale]
  const fontsReady = useFontsReady()

  return (
    // Animates on its own so a language change replays the content, not the header.
    <motion.header
      variants={item}
      initial="hidden"
      animate={fontsReady ? 'visible' : 'hidden'}
      className="flex w-full items-start justify-between"
    >
      {title ? (
        <div className="group/back relative flex items-center gap-2">
          <Link
            to="/{-$locale}"
            params={{ locale: toParam(locale) }}
            viewTransition
            aria-label={t.back}
            // Covers the title too, so the arrow is not the only thing to hit.
            className="after:absolute after:-inset-2 pointer-coarse:after:-inset-3"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              aria-hidden
              className="text-muted transition-[translate,color] duration-200 ease-out-expo group-hover/back:-translate-x-0.5 group-hover/back:text-fg"
            >
              <path d="M12 7H2M2 7L6 3M2 7L6 11" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </Link>
          <h1 className={nameClass}>{title}</h1>
        </div>
      ) : (
        <h1 className={nameClass}>{t.title}</h1>
      )}
      <div className="flex h-6.5 shrink-0 items-center gap-3.5">
        {action}
        <LanguageSwitch locale={locale} />
        <ThemeToggle label={t.themeLabel} />
      </div>
    </motion.header>
  )
}
