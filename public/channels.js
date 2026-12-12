export function channels(config, code) {
  const value = config[code]
  return (Array.isArray(value) ? value : [value]).filter(c => {
    if (!c || !c.credit?.trim?.() || typeof c.url !== 'string') return false
    try {
      const url = new URL(c.url)
      return c.url.startsWith('https://') && !url.username && !url.password
    } catch {return false}
  })
}
