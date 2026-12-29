function parseEventBlock(block) {
  const lines = block.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')
  let event = 'message'
  const dataLines = []

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue

    const separator = line.indexOf(':')
    const field = separator === -1 ? line : line.slice(0, separator)
    let value = separator === -1 ? '' : line.slice(separator + 1)
    if (value.startsWith(' ')) value = value.slice(1)

    if (field === 'event') event = value
    if (field === 'data') dataLines.push(value)
  }

  if (dataLines.length === 0) return null

  try {
    return { event, data: JSON.parse(dataLines.join('\n')) }
  } catch {
    throw new Error('Clove sent an invalid streaming event.')
  }
}

function findEventBoundary(buffer) {
  return /\r\n\r\n|\n\n|\r\r/.exec(buffer)
}

export async function* readSseEvents(body) {
  if (!body || typeof body.getReader !== 'function') {
    throw new Error('The streaming response did not include a readable body.')
  }

  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let reachedEnd = false

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (value) buffer += decoder.decode(value, { stream: true })

      if (done) {
        buffer += decoder.decode()
        reachedEnd = true
      }

      let boundary = findEventBoundary(buffer)
      while (boundary) {
        const block = buffer.slice(0, boundary.index)
        buffer = buffer.slice(boundary.index + boundary[0].length)
        const parsedEvent = parseEventBlock(block)
        if (parsedEvent) yield parsedEvent
        boundary = findEventBoundary(buffer)
      }

      if (done) {
        const finalEvent = parseEventBlock(buffer)
        if (finalEvent) yield finalEvent
        break
      }
    }
  } finally {
    if (!reachedEnd) {
      try {
        await reader.cancel()
      } catch {
        // The fetch may already have been aborted by New Chat or unmount.
      }
    }
    reader.releaseLock()
  }
}
