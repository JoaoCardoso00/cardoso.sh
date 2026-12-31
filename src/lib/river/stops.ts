import { copy, social } from '../i18n'
import type { Locale } from '../i18n'
import { HOME_LIMIT, projects, roleOf, siteOf } from '../projects'
import type { Stop } from './course'

// What there is to see along the river, in order. Projects come from
// `projects.ts`. A section with nothing in it has no place on the river.

// A piece for the lab or the writing section.
type Piece = {
  slug: string
  title: Record<Locale, string>
  // A date, or what it is.
  kind: Record<Locale, string>
  text: Record<Locale, string>
  href: string
}
// Each experiment is a flower and each article is a leaf. The first one brings
// its section, and its word on the riverbed, to the river.
const experiments: Piece[] = []
const articles: Piece[] = []

const EMAIL = social.email.replace('mailto:', '')
// Projects lean left and right in turn.
const SIDES = [-0.3, 0.32, -0.26]

export function getStops(locale: Locale): Stop[] {
  const t = copy[locale]
  const r = t.river

  const work: Stop[] = projects.slice(0, HOME_LIMIT).map((project) => {
    const site = siteOf(project, locale)
    return {
      id: project.slug,
      shape: project.shape ?? 'pad',
      side: 0,
      title: project.title,
      kind: roleOf(project, locale),
      text: project.description[locale],
      image: project.image && { src: project.image.src, alt: project.image.alt[locale] },
      links: [
        { label: new URL(site).hostname.replace('www.', ''), href: site },
        ...(project.caseStudy ? [{ label: t.caseStudy, href: project.caseStudy[locale] }] : []),
      ],
    }
  })
  const rest = projects.slice(HOME_LIMIT)
  if (rest.length > 0) {
    work.push({
      id: 'more',
      shape: 'pads',
      side: 0,
      title: r.more,
      kind: roleOf(rest[0], locale),
      text: `${new Intl.ListFormat(t.htmlLang).format(rest.map((project) => project.title))}.`,
      links: [{ label: t.seeAll, page: 'projects' }],
    })
  }

  const pieces = (list: Piece[], shape: Stop['shape'], word: string) =>
    list.map(
      (piece, i): Stop => ({
        id: piece.slug,
        word: i === 0 ? word : undefined,
        shape,
        side: 0,
        title: piece.title[locale],
        kind: piece.kind[locale],
        text: piece.text[locale],
        links: [{ label: `${r.reopen} ${piece.title[locale]}`, href: piece.href }],
      }),
    )

  return [
    {
      id: 'about',
      word: r.words.about,
      shape: 'canoe',
      side: 0.12,
      title: r.words.about,
      kind: r.hello,
      text: `${t.bio[0]}Tucupy${t.bio[1]}`,
    },
    ...work.map((stop, i) => ({ ...stop, side: SIDES[i % SIDES.length], word: i === 0 ? r.words.projects : undefined })),
    ...pieces(experiments, 'flower', r.words.lab),
    ...pieces(articles, 'leaf', r.words.writing),
    {
      id: 'contact',
      word: r.words.contact,
      shape: 'canoe',
      waving: true,
      side: -0.05,
      title: r.words.contact,
      kind: r.contact,
      mail: EMAIL,
      links: [
        { label: 'GitHub', href: social.github },
        { label: 'Instagram', href: social.instagram },
        { label: 'X', href: social.x },
      ],
    },
  ]
}
