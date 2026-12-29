import { useState } from 'react'
import { MAX_CHAT_MESSAGE_CHARACTERS } from '../chatContext.js'

function MessageInput({ onSend, isLoading }) {
  const [draft, setDraft] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    const message = draft.trim()
    if (!message || isLoading) return
    const accepted = onSend(message)
    if (accepted === false) return
    setDraft('')
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (isLoading) return
      handleSubmit(event)
    }
  }

  return (
    <div className="shrink-0 px-4 pb-4 pt-2 sm:px-8 sm:pb-6">
      <form onSubmit={handleSubmit} className="mx-auto max-w-3xl">
        <div className="rounded-2xl border border-white/[0.1] bg-[#1a1a1f] p-2 shadow-xl shadow-black/10 transition focus-within:border-violet-400/40">
          <label htmlFor="message" className="sr-only">Message Clove</label>
          <textarea
            id="message"
            value={draft}
            maxLength={MAX_CHAT_MESSAGE_CHARACTERS}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder="Ask Clove anything..."
            className="block max-h-40 min-h-12 w-full resize-y bg-transparent px-3 py-2 text-sm leading-6 text-zinc-100 outline-none placeholder:text-zinc-500"
          />
          <div className="flex items-center justify-between px-1 pb-0.5">
            <span className="pl-2 text-[11px] text-zinc-500"></span>
            <button
              type="submit"
              disabled={!draft.trim() || isLoading}
              className="flex h-9 items-center gap-2 rounded-xl bg-violet-500 px-3.5 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-400"
            >
              <span>Send</span>
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="m5 12 14-7-5 14-2.5-5.5L5 12Z" strokeLinejoin="round" /><path d="m11.5 13.5 3.5-3.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>
        <p className="mt-2 text-center text-[10px] text-zinc-600">Clove is a work in progress. Its replies are demo responses.</p>
      </form>
    </div>
  )
}

export default MessageInput
