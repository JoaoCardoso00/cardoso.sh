import { tucupy } from './i18n'
import type { Locale } from './i18n'
import type { Shape } from './river/course'

type Text = Record<Locale, string>

export type Project = {
  slug: string
  title: string
  // What you did on it.
  role: Text
  // Shown after the role, once you know it.
  year?: number
  description: Text
  // What it looks like on the river. A lily pad if left out.
  shape?: Shape
  // A screenshot at 4:3. Pages crop it from the bottom.
  image?: { src: string; alt: Text }
  // The live site, the same in both languages or one for each.
  site: string | Text
  caseStudy?: Text
}

const caseStudy = (slug: string): Text => ({
  en: `https://tucupy.com/en/projects/${slug}`,
  pt: `https://tucupy.com/pt/projects/${slug}`,
})

const lead: Text = { en: 'Lead designer and engineer', pt: 'Líder de design e engenharia' }

// Most important first. The home page and the river show the first `HOME_LIMIT`
// entries, and the projects page shows them all.
export const projects: Project[] = [
  {
    slug: 'tucupy',
    title: 'Tucupy',
    role: { en: 'Founder', pt: 'Founder' },
    description: {
      en: 'Software company in Belém, Brazil. Critical platforms for businesses and public institutions.',
      pt: 'Empresa de software em Belém. Plataformas críticas para empresas e instituições públicas.',
    },
    site: tucupy,
    shape: 'cuia',
    image: { src: '/work/tucupy.webp', alt: { en: 'Tucupy homepage', pt: 'Página inicial da Tucupy' } },
  },
  {
    slug: 'tickzi',
    title: 'Tickzi',
    role: lead,
    description: {
      en: 'Ticket sales and validation for concerts, festivals and events, with over 250,000 users. Every ticket is recorded on a blockchain to prevent fraud.',
      pt: 'Venda e validação de ingressos para shows, festivais e eventos, com mais de 250 mil usuários. Cada ingresso é registrado em blockchain para evitar fraudes.',
    },
    site: 'https://tickzi.com.br/',
    caseStudy: caseStudy('tickzi'),
    shape: 'ticket',
    image: {
      src: '/work/tickzi.webp',
      alt: { en: 'Tickzi homepage with search and featured events', pt: 'Página inicial da Tickzi com busca e eventos em destaque' },
    },
  },
  {
    slug: 'cbb',
    title: 'CBB',
    role: lead,
    description: {
      en: 'Portal of the Brazilian Basketball Confederation, with news, national teams, game calendar and standings. Scores update live.',
      pt: 'Portal da Confederação Brasileira de Basketball, com notícias, seleções, calendário de jogos e classificações. Placares ao vivo.',
    },
    site: 'https://cbb.com.br/',
    caseStudy: caseStudy('cbb'),
    shape: 'ball',
    image: {
      src: '/work/cbb.webp',
      alt: { en: 'Brazilian Basketball Confederation portal', pt: 'Portal da Confederação Brasileira de Basketball' },
    },
  },
  {
    slug: 'clube-do-remo',
    title: 'Clube do Remo',
    role: lead,
    description: {
      en: 'Official website of Clube do Remo, a football club from Belém, with news, matches and player profiles.',
      pt: 'Site oficial do Clube do Remo, com notícias, partidas e perfis dos jogadores.',
    },
    site: 'https://clubedoremo.com.br/',
    caseStudy: caseStudy('clube-do-remo'),
    // Remo is an oar.
    shape: 'shell',
    image: {
      src: '/work/clube-do-remo.webp',
      alt: { en: 'Official Clube do Remo website', pt: 'Site oficial do Clube do Remo' },
    },
  },
  {
    slug: 'a-rouparia',
    title: 'A Rouparia',
    role: lead,
    description: { en: 'Sports e-commerce for multiple clubs, with local operations.', pt: 'E-commerce esportivo multiclube, com operação local.' },
    site: 'https://arouparia.com',
    image: { src: '/work/a-rouparia.webp', alt: { en: 'A Rouparia website', pt: 'Site A Rouparia' } },
  },
  {
    slug: 'global-discounting',
    title: 'Global Discounting',
    role: lead,
    description: {
      en: 'Company website for media and sports rights financing.',
      pt: 'Site institucional para financiamento de direitos de mídia e esportes.',
    },
    site: 'https://www.globaldiscounting.com/',
    image: { src: '/work/global-discounting.webp', alt: { en: 'Global Discounting website', pt: 'Site Global Discounting' } },
  },
  {
    slug: 'gestor-consultoria',
    title: 'Gestor Consultoria',
    role: lead,
    description: {
      en: 'Company website for strategy and management services.',
      pt: 'Site institucional para serviços de estratégia e gestão.',
    },
    site: 'https://www.gestorconsultoria.com.br/pt/',
    image: { src: '/work/gestor-consultoria.webp', alt: { en: 'Gestor Consultoria website', pt: 'Site Gestor Consultoria' } },
  },
  {
    slug: 'meia-maratona-da-amazonia',
    title: 'Meia Maratona da Amazônia',
    role: lead,
    description: {
      en: 'Website of the Amazon half marathon, with race and course information.',
      pt: 'Site com informações da prova e do percurso.',
    },
    site: 'https://maratonadaamazonia.com.br/pt',
    image: {
      src: '/work/maratona-da-amazonia.webp',
      alt: { en: 'Meia Maratona da Amazônia website', pt: 'Site da Meia Maratona da Amazônia' },
    },
  },
  {
    slug: 'porto-exclusivo',
    title: 'Porto Exclusivo',
    role: lead,
    description: {
      en: 'Company website for personalized travel services.',
      pt: 'Site institucional para serviços de viagem personalizados.',
    },
    site: 'https://www.portoexclusivo.com/',
    image: { src: '/work/porto-exclusivo.webp', alt: { en: 'Porto Exclusivo website', pt: 'Site Porto Exclusivo' } },
  },
  {
    slug: 'cidade-091',
    title: 'Cidade 091',
    role: lead,
    description: { en: 'News portal from Belém, Pará.', pt: 'Portal de notícias de Belém, Pará.' },
    site: 'https://cidade091.com.br',
    image: { src: '/work/cidade-091.webp', alt: { en: 'Cidade 091 website', pt: 'Site Cidade 091' } },
  },
]

export const HOME_LIMIT = 4

export const siteOf = ({ site }: Project, locale: Locale) => (typeof site === 'string' ? site : site[locale])

export const roleOf = ({ role, year }: Project, locale: Locale) => (year ? `${role[locale]}, ${year}` : role[locale])
