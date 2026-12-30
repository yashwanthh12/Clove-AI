/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ReadableStream } from 'node:stream/web'
import { TextDecoder, TextEncoder } from 'node:util'
import App from './App.jsx'

let nextId = 0

function createSseResponse(signal) {
  let controller
  const body = new ReadableStream({
    start(streamController) {
      controller = streamController
    },
  })

  signal?.addEventListener('abort', () => {
    try {
      controller.error(new DOMException('The request was aborted.', 'AbortError'))
    } catch {
      // The response may already have completed before New Chat was selected.
    }
  }, { once: true })

  return {
    response: {
      ok: true,
      headers: { get: () => 'text/event-stream; charset=utf-8' },
      body,
    },
    send(event, data) {
      controller.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
    },
    finish() {
      controller.close()
    },
  }
}

function completedResponse(text) {
  const stream = createSseResponse()
  stream.send('delta', { text })
  stream.send('done', { finish_reason: 'stop' })
  stream.finish()
  return stream.response
}

function enterMessage(text) {
  fireEvent.change(screen.getByLabelText('Message Clove'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: /send/i }))
}

describe('SSE chat frontend', () => {
  beforeEach(() => {
    nextId = 0
    vi.stubGlobal('fetch', vi.fn())
    vi.stubGlobal('crypto', { randomUUID: () => `message-${++nextId}` })
    vi.stubGlobal('TextDecoder', TextDecoder)
    vi.stubGlobal('TextEncoder', TextEncoder)
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('renders chunks progressively into one assistant message', async () => {
    const stream = createSseResponse()
    fetch.mockResolvedValue(stream.response)
    const { container } = render(<App />)

    enterMessage('Stream a reply')
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:8000/chat/stream',
      expect.objectContaining({ method: 'POST', headers: expect.objectContaining({ Accept: 'text/event-stream' }) }),
    )

    await act(async () => stream.send('delta', { text: 'Hello' }))
    await waitFor(() => expect(container.textContent).toContain('Hello'))
    await act(async () => stream.send('delta', { text: ' world' }))
    await waitFor(() => expect(container.textContent).toContain('Hello world'))
    await act(async () => {
      stream.send('done', { finish_reason: 'stop' })
      stream.finish()
    })

    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
    expect(container.querySelectorAll('article')).toHaveLength(2)
    expect(container.querySelectorAll('article strong')).toHaveLength(0)
  })

  it('preserves text typed during a response and sends it after completion', async () => {
    const first = createSseResponse()
    const second = completedResponse('Second reply')
    fetch.mockResolvedValueOnce(first.response).mockResolvedValueOnce(second)
    render(<App />)

    enterMessage('First question')
    const input = screen.getByLabelText('Message Clove')
    fireEvent.change(input, { target: { value: 'typed while busy' } })
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: false })
    expect(input.value).toBe('typed while busy')
    expect(fetch).toHaveBeenCalledTimes(1)

    await act(async () => {
      first.send('delta', { text: 'First reply' })
      first.send('done', { finish_reason: 'stop' })
      first.finish()
    })
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())

    fireEvent.click(screen.getByRole('button', { name: /send/i }))
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    expect(JSON.parse(fetch.mock.calls[1][1].body).message).toBe('typed while busy')
    await waitFor(() => expect(document.body.textContent).toContain('Second reply'))
  })

  it('renders Markdown and keeps exponent notation intact while streaming', async () => {
    const stream = createSseResponse()
    fetch.mockResolvedValue(stream.response)
    const { container } = render(<App />)

    enterMessage('Show formatted output')
    await act(async () => {
      stream.send('delta', { text: '**bold** and `inline` with a**2 + b**2' })
      stream.send('done', { finish_reason: 'stop' })
      stream.finish()
    })

    await waitFor(() => expect(container.querySelector('strong')?.textContent).toBe('bold'))
    await waitFor(() => expect(container.querySelector('code')?.textContent).toBe('inline'))
    await waitFor(() => expect(container.textContent).toContain('a**2 + b**2'))
  })

  it('renders a Markdown table with a horizontally scrollable wrapper', async () => {
    const stream = createSseResponse()
    fetch.mockResolvedValue(stream.response)
    render(<App />)

    enterMessage('Show a small comparison table')
    await act(async () => {
      stream.send('delta', {
        text: '| Feature | Status |\n| --- | --- |\n| SSE | Active |',
      })
      stream.send('done', { finish_reason: 'stop' })
      stream.finish()
    })

    const table = await screen.findByRole('table', {}, { timeout: 5_000 })
    expect(table.parentElement.className).toContain('overflow-x-auto')
    expect(table.className).toContain('table-fixed')
    expect(screen.getByRole('columnheader', { name: 'Feature' }).className).toContain('px-2')
    expect(screen.getByRole('columnheader', { name: 'Feature' })).toBeTruthy()
    await waitFor(() => expect(screen.getByRole('cell', { name: 'Active' })).toBeTruthy())
  })

  it('aborts the active fetch on New Chat and ignores a late response', async () => {
    let resolveFetch
    let requestSignal
    fetch.mockImplementation((_url, options) => {
      requestSignal = options.signal
      return new Promise((resolve) => { resolveFetch = resolve })
    })
    render(<App />)

    enterMessage('Old question')
    fireEvent.click(screen.getByRole('button', { name: 'Start a new chat' }))
    expect(requestSignal.aborted).toBe(true)

    await act(async () => resolveFetch(completedResponse('Old reply must not appear')))
    expect(await screen.findByText(/What would you like to/)).toBeTruthy()
    expect(document.body.textContent).not.toContain('Old reply must not appear')
  })

  it('retries an interrupted stream with the original message and history', async () => {
    const first = completedResponse('Context reply')
    const interrupted = createSseResponse()
    const retry = completedResponse('Recovered reply')
    fetch
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(interrupted.response)
      .mockResolvedValueOnce(retry)
    render(<App />)

    enterMessage('Context question')
    await waitFor(() => expect(document.body.textContent).toContain('Context reply'))
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())

    enterMessage('Question to retry')
    const originalRequest = JSON.parse(fetch.mock.calls[1][1].body)
    await act(async () => {
      interrupted.send('delta', { text: 'Partial reply' })
      interrupted.send('error', { message: 'The stream was interrupted.' })
      interrupted.finish()
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
    const retriedRequest = JSON.parse(fetch.mock.calls[2][1].body)
    expect(retriedRequest).toEqual(originalRequest)
    await waitFor(() => expect(document.body.textContent).toContain('Recovered reply'))
    expect(document.body.textContent).not.toContain('Partial reply')
  })

  it('renders a long reply without truncating its streamed text', async () => {
    const stream = createSseResponse()
    fetch.mockResolvedValue(stream.response)
    const { container } = render(<App />)
    const longText = 'L'.repeat(1_000)

    enterMessage('Give me a long reply')
    await act(async () => {
      stream.send('delta', { text: longText.slice(0, 7_500) })
      stream.send('delta', { text: longText.slice(7_500) })
      stream.send('done', { finish_reason: 'stop' })
      stream.finish()
    })

    await waitFor(() => expect(container.textContent).toContain(longText), { timeout: 8_000 })
  }, 10_000)
})
