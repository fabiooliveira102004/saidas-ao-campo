import { MAX_FOTO } from '../dados/leitores'

/** Encolhe uma fotografia até caber num registo. Numa app que abre no telemóvel, uma imagem inteira da câmara pesava em todos os aparelhos. */
export async function lerFoto(f: File): Promise<string> {
  const img = await createImageBitmap(f), c = document.createElement('canvas')
  for (const [lado, qualidade] of [[1200, 0.75], [1100, 0.68], [1000, 0.62], [880, 0.6], [760, 0.58], [640, 0.55], [480, 0.5]]) {
    const k = Math.min(1, lado / Math.max(img.width, img.height))
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k))
    const g = c.getContext('2d')!
    // As imagens sem fundo ficavam pretas em JPEG.
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
    g.imageSmoothingQuality = 'high'
    g.drawImage(img, 0, 0, c.width, c.height)
    const r = c.toDataURL('image/jpeg', qualidade)
    if (r.length <= MAX_FOTO) return r
  }
  throw new Error('Não deu para encolher a fotografia.')
}
