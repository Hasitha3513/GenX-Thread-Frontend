export function save(text: string, name: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type })),
    link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
