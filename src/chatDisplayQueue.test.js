import { afterEach, describe, expect, it, vi } from 'vitest'
import { createChatDisplayQueue } from './chatDisplayQueue.js'

describe('createChatDisplayQueue', () => {
  afterEach(() => vi.useRealTimers())

  it('drains incoming text in order and reports completion after the queue is empty', () => {
    vi.useFakeTimers()
    const updates = []
    const onDrain = vi.fn()
    const queue = createChatDisplayQueue({
      onUpdate: (text) => updates.push(text),
      onDrain,
    })

    queue.enqueue('First ')
    queue.enqueue('🌱second')
    queue.finish()
    expect(onDrain).not.toHaveBeenCalled()

    vi.runAllTimers()

    expect(updates.at(-1)).toBe('First 🌱second')
    expect(onDrain).toHaveBeenCalledTimes(1)
  })

  it('flushes all pending text once when another message needs to start', () => {
    vi.useFakeTimers()
    const onUpdate = vi.fn()
    const onDrain = vi.fn()
    const queue = createChatDisplayQueue({ onUpdate, onDrain })
    const text = 'long reply '.repeat(500)

    queue.enqueue(text)
    queue.flush()
    vi.runAllTimers()

    expect(onUpdate).toHaveBeenLastCalledWith(text)
    expect(onDrain).toHaveBeenCalledTimes(1)
  })

  it('drains a large completed reply without dropping or reordering characters', () => {
    vi.useFakeTimers()
    const updates = []
    const onDrain = vi.fn()
    const queue = createChatDisplayQueue({
      onUpdate: (text) => updates.push(text),
      onDrain,
    })
    const text = '0123456789'.repeat(500)

    queue.enqueue(text.slice(0, 2_500))
    queue.enqueue(text.slice(2_500))
    queue.finish()
    vi.runAllTimers()

    expect(updates.at(-1)).toBe(text)
    expect(onDrain).toHaveBeenCalledTimes(1)
  })

  it('cancels pending updates without emitting stale text', () => {
    vi.useFakeTimers()
    const onUpdate = vi.fn()
    const onDrain = vi.fn()
    const queue = createChatDisplayQueue({ onUpdate, onDrain })

    queue.enqueue('stale text')
    queue.cancel()
    vi.runAllTimers()

    expect(onUpdate).not.toHaveBeenCalled()
    expect(onDrain).not.toHaveBeenCalled()
  })
})
