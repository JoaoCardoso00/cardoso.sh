export type Locale = 'en' | 'pt'

// The URL carries the locale: `/` is English, `/pt` is Portuguese.
export function toLocale(param: string | undefined): Locale {
  return param === 'pt' ? 'pt' : 'en'
}

export function toParam(locale: Locale): 'pt' | undefined {
  return locale === 'pt' ? 'pt' : undefined
}

export const copy = {
  en: {
    htmlLang: 'en',
    title: 'Cardoso',
    statement: ['Crafting', 'beautiful interfaces for the web.'],
    // Text before the Tucupy link, then text after it.
    bio: [
      'Experimenting with interaction and motion for great user experiences. Founder of ',
      ', a software company in Belém, Brazil.',
    ],
    projects: 'Projects',
    seeAll: 'See all projects',
    caseStudy: 'Case study',
    noProjects: 'Nothing here yet.',
    back: 'Back to home',
    links: ['Find me on ', ', ', ' and ', ', or send me an ', '.'],
    email: 'email',
    themeLabel: 'Switch theme',
    switchTo: 'Mudar para Português',
    river: {
      label:
        'A river through a rainforest, drawn with text characters. Scroll or use the arrow keys to swim. Places open when you reach them, and Enter goes to the next one. Boring mode has the same content as a plain page.',
      map: 'Map',
      closeMap: 'Close map',
      boring: 'Boring mode',
      // Phones have no room for the full labels.
      short: { closeMap: 'Close', boring: 'Boring' },
      fun: 'Fun mode',
      scroll: 'Scroll to swim',
      swipe: 'Swipe up to swim',
      next: 'Next',
      reopen: 'Open',
      whisper: 'psst',
      doom: {
        leave: 'Back to the river',
        loading: 'Loading',
        failed: 'It did not load. The river is still there.',
        keys: 'Arrows or WASD to move, Space to shoot, E to open doors, Enter to choose',
        fire: 'Shoot',
        open: 'Open',
        choose: 'Enter',
        menu: 'Menu',
      },
      more: 'More projects',
      // Copies the address.
      email: 'Email',
      copied: 'Copied',
      hello: 'Hello',
      words: { about: 'About me', projects: 'Projects', lab: 'The lab', writing: 'Writing', contact: 'Say hi' },
      contact: 'Contact',
    },
  },
  pt: {
    htmlLang: 'pt-BR',
    title: 'Cardoso',
    statement: ['Criando', 'interfaces incríveis para a web.'],
    bio: [
      'Trabalho com interação e animação para melhorar a experiência do usuário. Founder da ',
      ', empresa de software em Belém.',
    ],
    projects: 'Projetos',
    seeAll: 'Ver todos os projetos',
    caseStudy: 'Estudo de caso',
    noProjects: 'Nada por aqui ainda.',
    back: 'Voltar ao início',
    links: ['Estou no ', ', no ', ' e no ', ', ou mande um ', '.'],
    email: 'email',
    themeLabel: 'Trocar tema',
    switchTo: 'Switch to English',
    river: {
      label:
        'Um rio no meio da floresta, desenhado com caracteres de texto. Role a página ou use as setas para nadar. Os lugares abrem quando você chega, e Enter vai para o próximo. O modo chato tem o mesmo conteúdo em uma página simples.',
      map: 'Mapa',
      closeMap: 'Fechar mapa',
      boring: 'Modo chato',
      short: { closeMap: 'Fechar', boring: 'Chato' },
      fun: 'Modo divertido',
      scroll: 'Role para nadar',
      swipe: 'Deslize para nadar',
      next: 'Próximo',
      reopen: 'Abrir',
      whisper: 'psiu',
      doom: {
        leave: 'Voltar para o rio',
        loading: 'Carregando',
        failed: 'Não carregou. O rio continua lá.',
        keys: 'Setas ou WASD para andar, Espaço para atirar, E para abrir portas, Enter para escolher',
        fire: 'Atirar',
        open: 'Abrir',
        choose: 'Enter',
        menu: 'Menu',
      },
      more: 'Mais projetos',
      email: 'Email',
      copied: 'Copiado',
      hello: 'Olá',
      words: { about: 'Sobre mim', projects: 'Projetos', lab: 'Laboratório', writing: 'Textos', contact: 'Diga oi' },
      contact: 'Contato',
    },
  },
} as const satisfies Record<Locale, unknown>

export const tucupy: Record<Locale, string> = {
  en: 'https://tucupy.com/en',
  pt: 'https://tucupy.com/pt',
}

export const social = {
  github: 'https://github.com/JoaoCardoso00',
  instagram: 'https://www.instagram.com/joaovitorcardosoq/',
  x: 'https://x.com/daarkeae',
  email: 'mailto:hi@cardoso.sh',
}
