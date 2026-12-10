import serifN from '../letras/Serif-Regular.ttf?url'
import serifB from '../letras/Serif-Bold.ttf?url'
import sansN from '../letras/Sans-Regular.ttf?url'
import sansB from '../letras/Sans-Bold.ttf?url'
import type { ConfigFolha } from '../dados/tipos'
import type { Medir } from './compor'
import type { Letras } from './pdf'

type Letra = ConfigFolha['letra']
const URLS = { serif: [serifN, serifB], sans: [sansN, sansB] }
export const familia = (l: Letra) => (l === 'serif' ? 'FolhaSerif' : 'FolhaSans')

/** Tem de acabar antes do primeiro desenho, para as medidas do ecrã baterem certo com as do PDF. */
export async function carregarLetras() {
  await Promise.all(
    (['serif', 'sans'] as const).flatMap((l) =>
      URLS[l].map(async (url, i) => {
        const f = new FontFace(familia(l), `url(${url})`, { weight: i ? '700' : '400' })
        document.fonts.add(await f.load())
      }),
    ),
  )
}

const ctx = document.createElement('canvas').getContext('2d')!
export const medidor = (l: Letra): Medir => (txt, tam, negrito) => {
  ctx.font = `${negrito ? 700 : 400} 100px ${familia(l)}`
  return (ctx.measureText(txt).width * tam) / 100
}

export async function bytesLetras(l: Letra): Promise<Letras> {
  const [normal, negrito] = await Promise.all(URLS[l].map(async (u) => {
    const r = await fetch(u)
    if (!r.ok) throw new Error('Não foi possível ler a letra da folha.')
    return r.arrayBuffer()
  }))
  return { normal, negrito }
}
