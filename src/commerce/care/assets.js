// Large, user-supplied photos stay out of the localStorage ledger.
function openMedia() {
  return new Promise((ok, fail) => {
    const req = indexedDB.open('hmtp:tyre-media', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('frames')
    req.onsuccess = () => ok(req.result)
    req.onerror = () => fail(req.error)
  })
}
export async function frames(key, files) {
  const db = await openMedia()
  try {
    return await new Promise((ok, fail) => {
      const tx = db.transaction('frames', files === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore('frames')
      const req =
        files === undefined ? store.get(key) : files === null ? store.delete(key) : store.put(files, key)
      tx.oncomplete = () => ok(req.result)
      tx.onabort = () => fail(tx.error)
    })
  } finally {
    db.close()
  }
}
export async function packFrames(input) {
  const list = Array.from(input).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  if (
    list.length < 4 ||
    list.length > 120 ||
    list.some((x) => !['image/jpeg', 'image/webp', 'image/png'].includes(x.type) || x.size > 12e6)
  )
    throw Error('Select 4–120 numbered JPEG, PNG or WebP frames up to 12 MB each.')
  const output = []
  const c = document.createElement('canvas'),
    ctx = c.getContext('2d')
  for (const file of list) {
    const img = await createImageBitmap(file)
    const scale = Math.min(1, 1000 / Math.max(img.width, img.height))
    c.width = Math.max(1, Math.round(scale * img.width))
    c.height = Math.max(1, Math.round(scale * img.height))
    ctx.drawImage(img, 0, 0, c.width, c.height)
    img.close()
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/webp', 0.88))
    if (!blob) throw Error('Unsupported image.')
    output.push(blob)
  }
  return output
}
