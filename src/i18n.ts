// Languages. Texts of the interface live here; texts about a city live in its city.json as {"en": "...", "pt": "..."}.
// To add a language: a column here, its code in the city files (npm test names every missing one).

export const languages = { en: 'English', pt: 'Português' } as const
export type Lang = keyof typeof languages
export type Text = string | Record<Lang, string>

const words = {
  through: { en: 'through time', pt: 'através do tempo' },
  scene: { en: "Three-dimensional bird's-eye view of the city", pt: 'Vista aérea tridimensional da cidade' },
  loading: { en: 'Building the city…', pt: 'Construindo a cidade…' },
  failed: { en: 'The city could not be loaded', pt: 'Não foi possível carregar a cidade' },
  north: { en: 'North up', pt: 'Norte acima' },
  cities: { en: 'Change city, staying in the same year', pt: 'Mudar de cidade, no mesmo ano' },
  region: { en: 'Map of the region', pt: 'Mapa da região' },
  city: { en: 'Back to the city', pt: 'Voltar à cidade' },
  whole: { en: 'Whole map', pt: 'Mapa inteiro' },
  home: { en: 'Whole city', pt: 'Cidade inteira' },
  events: { en: 'Events', pt: 'Eventos' },
  about: { en: 'What is real here?', pt: 'O que é real aqui?' },
  donate: { en: 'Donate', pt: 'Doar' },
  donateText: {
    en: 'This takes a ton of time: reading first-hand accounts, digging through neglected museum websites for the articles that actually matter, and going to libraries to read the physical documents there. If you like it, please donate so I can keep it up!',
    pt: 'Isto aqui dá muito trabalho: ler relatos de primeira mão, garimpar em sites malcuidados de museus os artigos que realmente importam e ir a bibliotecas ler os documentos físicos. Se você gosta, por favor, doe para que eu possa continuar!',
  },
  amount: { en: 'Amount', pt: 'Valor' },
  payBy: { en: 'Pay by', pt: 'Pagar com' },
  card: { en: 'Card', pt: 'Cartão' },
  pixHow: { en: "Scan the code with your bank's app, or copy it and paste it there. Pix needs a Brazilian bank account.", pt: 'Leia o código com o aplicativo do seu banco, ou copie e cole no aplicativo (Pix Copia e Cola).' },
  pixPicture: { en: 'QR code for the Pix payment', pt: 'QR code do pagamento por Pix' },
  pixCode: { en: 'Pix code to copy', pt: 'Código Pix para copiar' },
  copyPix: { en: 'Copy Pix code', pt: 'Copiar código Pix' },
  copied: { en: 'Copied', pt: 'Copiado' },
  cardHow: { en: 'You pay on a page of Stripe, which opens in a new tab. This site never sees your card.', pt: 'O pagamento é feito em uma página da Stripe, que abre em outra aba. Este site nunca vê o seu cartão.' },
  toCard: { en: 'Pay by card', pt: 'Pagar com cartão' },
  language: { en: 'Language', pt: 'Idioma' },
  play: { en: 'Play', pt: 'Iniciar' },
  pause: { en: 'Pause', pt: 'Pausar' },
  story: { en: 'By event', pt: 'Por evento' },
  years: { en: 'By year', pt: 'Por ano' },
  showEvents: { en: 'Show events', pt: 'Mostrar eventos' },
  showCard: { en: 'Show event card', pt: 'Mostrar cartão' },
  menu: { en: 'More', pt: 'Mais' },
  music: { en: 'Sound', pt: 'Som' },
  heard: { en: 'Music and sounds (cut, faded and brought to one loudness)', pt: 'Música e sons (cortados, suavizados nas pontas e com volume igualado)' },
  mode: { en: 'How to move through time', pt: 'Como avançar no tempo' },
  slower: { en: 'Slower', pt: 'Mais devagar' },
  faster: { en: 'Faster', pt: 'Mais rápido' },
  speed: { en: 'Speed', pt: 'Velocidade' },
  previous: { en: 'Previous event', pt: 'Evento anterior' },
  next: { en: 'Next event', pt: 'Próximo evento' },
  year: { en: 'Year', pt: 'Ano' },
  close: { en: 'Close', pt: 'Fechar' },
  info: { en: 'About this place', pt: 'Sobre este lugar' },
  since: { en: 'since', pt: 'desde' },
  sources: { en: 'Sources', pt: 'Fontes' },
  primary: { en: 'primary source', pt: 'fonte primária' },
  of: { en: 'of', pt: 'de' },
  mapped: { en: 'Mapped', pt: 'Mapeado' },
  mappedText: {
    en: "Today's water, streets and {mapped} buildings. {withHeight} of them have a recorded height; the others take the usual height of their neighbourhood.",
    pt: 'As águas, as ruas e {mapped} edifícios de hoje. {withHeight} deles têm altura registrada; os outros recebem a altura comum da vizinhança.',
  },
  interpreted: { en: 'Interpreted', pt: 'Interpretado' },
  interpretedText: {
    en: 'Earlier shorelines and river beds, the hills that were removed, how far the city reached in each period, and where lost streets ran. These are approximate outlines, not traced from surveys.',
    pt: 'O litoral e os leitos de rio antigos, os morros arrasados, até onde a cidade chegava em cada época e o traçado das ruas desaparecidas. São contornos aproximados, não decalcados de levantamentos.',
  },
  invented: { en: 'Invented', pt: 'Inventado' },
  inventedText: {
    en: "{invented} earlier houses, all trees and fields, and the years in which today's ordinary buildings were built. They show density and character, not particular houses.",
    pt: '{invented} casas antigas, todas as árvores e plantações, e os anos de construção dos edifícios comuns de hoje. Mostram densidade e caráter, não casas específicas.',
  },
  simplified: { en: 'Simplified', pt: 'Simplificado' },
  simplifiedText: {
    en: 'Landmarks are plain models, and a few are drawn larger than life so that they can be seen. People, boats, trains and trams are drawn larger too. On the regional maps heights are exaggerated, everything that moves is a symbol, and old roads are approximate. All movement shows that something happened there, not exactly how it looked.',
    pt: 'Os marcos são modelos simples, e alguns aparecem maiores que o real para serem vistos. Pessoas, barcos, trens e bondes também são ampliados. Nos mapas da região o relevo é exagerado, tudo o que se move é um símbolo e os caminhos antigos são aproximados. Todo movimento mostra que algo aconteceu ali, não exatamente como foi.',
  },
} satisfies Record<string, Record<Lang, string>>
export type Word = keyof typeof words

const known = (code: string | null | undefined): Lang | undefined => { const c = code?.slice(0, 2).toLowerCase(); return c && c in languages ? c as Lang : undefined }
const stored = () => { try { return localStorage.getItem('language') } catch { return null } }
let current: Lang = known(new URLSearchParams(location.search).get('lang')) ?? known(stored()) ?? navigator.languages.map(known).find(Boolean) ?? 'en'

export const language = () => current
export function setLanguage(lang: Lang) {
  current = lang
  try { localStorage.setItem('language', lang) } catch { /* private window: the choice lasts until the page closes */ }
}
export const say = (text: Text) => typeof text === 'string' ? text : text[current] ?? text.en
export const word = (key: Word, values: Record<string, number> = {}) =>
  words[key][current].replace(/\{(\w+)\}/g, (_, name) => values[name].toLocaleString(current === 'pt' ? 'pt-BR' : 'en'))
