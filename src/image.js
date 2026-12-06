const readImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('unreadable'))
    }
    img.src = url
  })

function draw(img, maxSide, background) {
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))
  const ctx = canvas.getContext('2d')
  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas
}

// Photos (backgrounds): JPEG, shrunk until the text fits comfortably inside a 1 MiB Firestore document
export async function compressPhoto(file, { maxSide = 1600, limit = 700000 } = {}) {
  const img = await readImage(file)
  let side = maxSide
  for (let i = 0; i < 6; i++) {
    const canvas = draw(img, side, '#ffffff')
    for (const quality of [0.82, 0.7, 0.58, 0.45]) {
      const url = canvas.toDataURL('image/jpeg', quality)
      if (url.length <= limit) return url
    }
    side = Math.round(side * 0.8)
  }
  throw new Error('too-large')
}

// Logo: PNG keeps transparency; falls back to JPEG only if the PNG is too big
export async function compressLogo(file) {
  const img = await readImage(file)
  const png = draw(img, 400).toDataURL('image/png')
  if (png.length <= 250000) return png
  const jpg = draw(img, 400, '#ffffff').toDataURL('image/jpeg', 0.85)
  if (jpg.length > 400000) throw new Error('too-large')
  return jpg
}

// Seal or stamp: removes a white or checkered background, trims empty margins, keeps transparency
export async function compressSeal(file, { maxSide = 420, limit = 300000 } = {}) {
  const img = await readImage(file)
  const work = draw(img, 1000) // a reduced copy keeps big files fast
  const ctx = work.getContext('2d')
  const data = ctx.getImageData(0, 0, work.width, work.height)
  const px = data.data

  let minX = work.width, minY = work.height, maxX = -1, maxY = -1
  for (let y = 0; y < work.height; y++) {
    for (let x = 0; x < work.width; x++) {
      const i = (y * work.width + x) * 4
      // Ink has a weak green or blue channel (red, blue, black ink). White and light grey do not.
      const ink = 255 - Math.min(px[i + 1], px[i + 2])
      const keep = Math.min(1, Math.max(0, (ink - 55) / 80))
      px[i + 3] = Math.round(px[i + 3] * keep)
      if (px[i + 3] > 24) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < 0) throw new Error('unreadable') // nothing left after removing the background
  ctx.putImageData(data, 0, 0)

  const pad = 4
  const sx = Math.max(0, minX - pad)
  const sy = Math.max(0, minY - pad)
  const cw = Math.min(work.width, maxX + pad + 1) - sx
  const ch = Math.min(work.height, maxY + pad + 1) - sy

  let side = maxSide
  for (let i = 0; i < 5; i++) {
    const scale = Math.min(1, side / Math.max(cw, ch))
    const out = document.createElement('canvas')
    out.width = Math.max(1, Math.round(cw * scale))
    out.height = Math.max(1, Math.round(ch * scale))
    out.getContext('2d').drawImage(work, sx, sy, cw, ch, 0, 0, out.width, out.height)
    const url = out.toDataURL('image/png')
    if (url.length <= limit) return url
    side = Math.round(side * 0.8)
  }
  throw new Error('too-large')
}