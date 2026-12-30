const DISPLAY_INTERVAL_MS = 35
const MAX_UNITS_PER_TICK = 120
const TARGET_DRAIN_TICKS = 30
const graphemeSegmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  : null

function splitIntoDisplayUnits(text) {
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(text), ({ segment }) => segment)
  }
  return Array.from(text)
}

export function createChatDisplayQueue({ onUpdate, onDrain }) {
  let pending = []
  let displayed = ''
  let timer = null
  let finished = false
  let stopped = false

  function completeIfDrained() {
    if (finished && pending.length === 0 && !stopped) {
      stopped = true
      onDrain()
    }
  }

  function schedule() {
    if (timer === null && !stopped && pending.length > 0) {
      timer = setTimeout(tick, DISPLAY_INTERVAL_MS)
    }
  }

  function tick() {
    timer = null
    if (stopped) return

    const batchSize = Math.min(
      MAX_UNITS_PER_TICK,
      Math.max(2, Math.ceil(pending.length / TARGET_DRAIN_TICKS)),
    )
    displayed += pending.splice(0, batchSize).join('')
    onUpdate(displayed)

    if (pending.length > 0) schedule()
    else completeIfDrained()
  }

  return {
    enqueue(text) {
      if (stopped || finished || !text) return
      for (const unit of splitIntoDisplayUnits(text)) pending.push(unit)
      schedule()
    },

    finish() {
      if (stopped) return
      finished = true
      if (pending.length > 0) schedule()
      else completeIfDrained()
    },

    flush() {
      if (stopped) return
      if (timer !== null) clearTimeout(timer)
      timer = null
      displayed += pending.join('')
      pending = []
      onUpdate(displayed)
      stopped = true
      onDrain()
    },

    cancel() {
      if (timer !== null) clearTimeout(timer)
      timer = null
      pending = []
      stopped = true
    },
  }
}
