export function buildStorefrontLocation(location, query, itemId = '') {
  const params = new URLSearchParams(location.search)
  params.delete('view')
  if (query) params.set('q', query)
  else params.delete('q')
  if (itemId) params.set('item', itemId)
  else params.delete('item')
  const search = params.toString()
  return `${location.pathname}${search ? `?${search}` : ''}${location.hash}`
}

export function isPlainLeftClick(event) {
  return event.button === 0
    && !event.defaultPrevented
    && !event.metaKey
    && !event.ctrlKey
    && !event.shiftKey
    && !event.altKey
}
