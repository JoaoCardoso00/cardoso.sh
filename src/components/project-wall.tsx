import { motion } from 'motion/react'
import type { Locale } from '#/lib/i18n'
import { copy } from '#/lib/i18n'
import { item } from '#/lib/motion'
import { siteOf } from '#/lib/projects'
import type { Project } from '#/lib/projects'

// Size says what matters most: the first project of a role spans the page,
// ones with a case study take half, and the rest a third.
const sizes = {
  wide: 'col-span-6',
  half: 'col-span-6 sm:col-span-3',
  third: 'col-span-3 sm:col-span-2',
}
type Size = keyof typeof sizes
// Where each size crops the screenshots, chosen so none is cut through a line of text.
const crops: Record<Size, string> = { wide: 'aspect-5/3', half: 'aspect-[1.57]', third: 'aspect-4/3' }

// Projects by role, so each role is said once instead of on every project.
function byRole(projects: Project[], locale: Locale) {
  const groups = new Map<string, Project[]>()
  for (const project of projects) {
    const role = project.role[locale]
    groups.set(role, [...(groups.get(role) ?? []), project])
  }
  return [...groups]
}

export function ProjectWall({ projects, locale }: { projects: Project[]; locale: Locale }) {
  return (
    <div className="flex flex-col gap-20 pb-24 sm:gap-28">
      {byRole(projects, locale).map(([role, group]) => (
        <section key={role} className="grid gap-x-10 gap-y-6 lg:grid-cols-[9rem_1fr]">
          <motion.h2 variants={item} className="font-mono text-[13px]/5 font-normal text-balance text-muted lg:sticky lg:top-12 lg:self-start">
            {role}
          </motion.h2>
          <ul className="grid grid-cols-6 gap-x-4 gap-y-12 sm:gap-x-6 sm:gap-y-16">
            {group.map((project, i) => (
              <Entry key={project.slug} project={project} size={i === 0 ? 'wide' : project.caseStudy ? 'half' : 'third'} locale={locale} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function Entry({ project, size, locale }: { project: Project; size: Size; locale: Locale }) {
  const small = size === 'third'

  return (
    <motion.li variants={item} className={`flex flex-col gap-4 ${sizes[size]}`}>
      <a href={siteOf(project, locale)} className="group/entry flex flex-col gap-4">
        {project.image && (
          // The hairline keeps dark screenshots from melting into a dark page, and white ones into a white page.
          <span className="relative block overflow-hidden rounded-[5px] after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-fg/10 after:ring-inset">
            <img
              src={project.image.src}
              alt={project.image.alt[locale]}
              width={1200}
              height={900}
              loading={size === 'wide' ? 'eager' : 'lazy'}
              decoding="async"
              className={`w-full object-cover object-top transition-[scale] duration-500 ease-out-expo group-hover/entry:scale-[1.015] ${crops[size]}`}
            />
          </span>
        )}
        <span className={`flex items-baseline gap-3 tracking-[-0.01em] text-fg ${small ? 'text-[15px]/5.5' : 'text-[17px]/6.5'}`}>
          <span className="underline decoration-transparent decoration-1 underline-offset-4 transition-[text-decoration-color] duration-150 group-hover/entry:decoration-fg">
            {project.title}
          </span>
          {project.year && <span className="font-mono text-[13px]/4 tracking-normal text-muted">{project.year}</span>}
        </span>
      </a>
      <p className={`-mt-3 max-w-140 text-pretty text-muted ${small ? 'text-[15px]/5.5' : 'text-[17px]/6.5 tracking-[-0.005em]'}`}>
        {project.description[locale]}
        {project.caseStudy && (
          <>
            {' '}
            <a href={project.caseStudy[locale]} className="link whitespace-nowrap">
              {copy[locale].caseStudy}
            </a>
          </>
        )}
      </p>
    </motion.li>
  )
}
