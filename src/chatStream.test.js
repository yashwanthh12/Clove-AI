import { describe, expect, it } from 'vitest'
import { ReadableStream } from 'node:stream/web'
import { TextEncoder } from 'node:util'
import { readSseEvents } from './chatStream.js'

describe('readSseEvents', () => {
  it('parses split UTF-8 data, CRLF boundaries, and multiple events', async () => {
    const source = 'event: delta\r\ndata: {"text":"\u{1F331}"}\r\n\r\nevent: done\r\ndata: {"finish_reason":"stop"}\r\n\r\n'
    const bytes = new TextEncoder().encode(source)
    const emojiStart = bytes.indexOf(0xf0)
    const delimiter = new TextEncoder().encode('\r\n\r\n')
    const delimiterStart = bytes.findIndex((byte, index) => (
      delimiter.every((value, offset) => bytes[index + offset] === value)
    ))
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, emojiStart + 2))
        controller.enqueue(bytes.slice(emojiStart + 2, delimiterStart + 2))
        controller.enqueue(bytes.slice(delimiterStart + 2))
        controller.close()
      },
    })

    const events = []
    for await (const event of readSseEvents(body)) events.push(event)

    expect(events).toEqual([
      { event: 'delta', data: { text: '\u{1F331}' } },
      { event: 'done', data: { finish_reason: 'stop' } },
    ])
  })

  it('rejects malformed JSON without exposing parser details', async () => {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('event: delta\ndata: {bad json}\n\n'))
        controller.close()
      },
    })

    await expect(async () => {
      for await (const _event of readSseEvents(body)) {
        // Consume the stream so the malformed event is parsed.
      }
    }).rejects.toThrow('Clove sent an invalid streaming event.')
  })
})
