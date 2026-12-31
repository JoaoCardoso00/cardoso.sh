import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import type { Locale } from '#/lib/i18n'
import { copy, toParam } from '#/lib/i18n'
import type { Stop } from '#/lib/river/course'

const button =
  'inline-flex cursor-pointer items-center rounded-[3px] border px-3 py-1.5 text-[14px]/5 transition-[color,background-color,scale] duration-150 ease-out active:scale-[0.97] pointer-coarse:px-4 pointer-coarse:py-2.5'
const primary = `${button} border-fg bg-fg text-bg`
const secondary = `${button} border-line text-fg hover:border-fg hover:bg-fg hover:text-bg`

// The words for the place you are at. They appear in a clearing beside it, or
// below it on a phone.
export function RiverPanel({
  stop,
  next,
  on,
  locale,
}: {
  stop?: Stop
  next?: Stop
  on: boolean
  locale: Locale
}) {
  const r = copy[locale].river
  const panel = useRef<HTMLElement>(null)
  const mail = useRef<HTMLAnchorElement>(null)
  const [copied, setCopied] = useState(false)

  useLayoutEffect(() => {
    const element = panel.current
    if (!element || !on) return
    element.scrollTop = 0
    setCopied(false)
    // A swipe on the text still swims, unless the text itself needs to scroll.
    element.style.touchAction = element.scrollHeight > element.clientHeight + 1 ? 'pan-y' : 'none'
  }, [stop, on])

  // Has the next picture ready before you get there.
  useEffect(() => {
    if (on && next?.image) new Image().src = next.image.src
  }, [on, next])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])

  async function copyMail(address: string) {
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
    } catch {
      // Without clipboard access, leave the address selected instead.
      if (mail.current) getSelection()?.selectAllChildren(mail.current)
    }
  }

  return (
    <section
      ref={panel}
      data-panel
      data-quiet={on ? 'on' : 'off'}
      data-reach="96"
      aria-live="polite"
      className={`absolute top-1/2 right-14 max-h-[calc(100%-140px)] w-97.5 overflow-y-auto transition-[opacity,translate,visibility] select-text max-[760px]:inset-x-5 max-[760px]:top-auto max-[760px]:bottom-[calc(24px+env(safe-area-inset-bottom))] max-[760px]:max-h-[60%] max-[760px]:w-auto ${
        on
          ? '-translate-y-1/2 opacity-100 delay-200 duration-500 ease-out-expo max-[760px]:translate-y-0'
          : 'invisible -translate-y-[calc(50%-14px)] opacity-0 duration-150 ease-out max-[760px]:translate-y-3.5'
      }`}
    >
      {stop && (
        <>
          <p className="pb-2 text-[14px]/5 text-muted">{stop.kind}</p>
          <h2 className="font-serif text-[50px]/12.5 tracking-[-0.01em] text-balance text-fg italic max-[760px]:text-[40px]/10">
            {stop.title}
          </h2>
          {stop.image && (
            <img
              key={stop.id}
              src={stop.image.src}
              alt={stop.image.alt}
              // Smaller on short screens, and gone where it would push the text away.
              className="mt-5 aspect-5/3 w-full rounded-[4px] bg-line/30 object-cover object-top max-[760px]:mt-4 max-[760px]:aspect-5/2 [@media(max-height:640px)]:hidden [@media(max-height:760px)]:aspect-21/9 max-[760px]:[@media(max-height:740px)]:hidden"
            />
          )}
          {stop.text && <p className="pt-4.5 text-[17px]/6.75 text-pretty text-fg max-[760px]:text-[16px]/6.25">{stop.text}</p>}
          {stop.mail && (
            <a ref={mail} href={`mailto:${stop.mail}`} className="link mt-4 inline-block text-[21px]/7.5">
              {stop.mail}
            </a>
          )}
          {(stop.mail || stop.links) && (
            <div className="flex flex-wrap gap-1.5 pt-6">
              {stop.mail && (
                <button type="button" onClick={() => copyMail(stop.mail!)} className={primary}>
                  {/* Both words hold their place, so the button keeps its width. */}
                  <span className="grid justify-items-center *:col-start-1 *:row-start-1">
                    <span className={copied ? 'invisible' : ''}>{r.email}</span>
                    <span className={copied ? '' : 'invisible'}>{r.copied}</span>
                  </span>
                </button>
              )}
              {stop.links?.map((link) =>
                'page' in link ? (
                  <Link key={link.page} to="/{-$locale}/projects" params={{ locale: toParam(locale) }} viewTransition className={secondary}>
                    {link.label}
                  </Link>
                ) : (
                  <a key={link.href} href={link.href} target="_blank" rel="noopener" className={secondary}>
                    {link.label}
                  </a>
                ),
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
