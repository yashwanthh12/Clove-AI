function SparkleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
      <path d="M12 2.8 14.2 9.8 21.2 12l-7 2.2-2.2 7-2.2-7L2.8 12l7-2.2L12 2.8Z" />
    </svg>
  )
}

function ChatWindow({ messages, suggestions, onSuggestionClick, isLoading, error, onRetry }) {
  const hasMessages = messages.length > 0

  return (
    <section id="chat" className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.06] px-5 sm:px-8">
        <div>
          <p className="text-sm font-medium text-zinc-200">Your space</p>
          <p className="mt-0.5 text-xs text-zinc-500">A thoughtful assistant for whatever's next</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-400/10 bg-emerald-400/[0.05] px-2.5 py-1.5 text-[11px] text-emerald-300">
          <span className="size-1.5 rounded-full bg-emerald-400" /> Ready to help
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
        <div className={`mx-auto flex w-full max-w-3xl flex-col ${hasMessages ? 'gap-6' : 'min-h-full justify-center'}`}>
          {!hasMessages ? (
            <div className="py-8 sm:py-12">
              <div className="mx-auto mb-5 grid size-12 place-items-center rounded-2xl bg-violet-500/10 text-violet-300 ring-1 ring-violet-300/15">
                <SparkleIcon />
              </div>
              <p className="text-center text-xs font-medium uppercase tracking-[0.2em] text-violet-300/80">Welcome to Clove</p>
              <h1 className="mx-auto mt-4 max-w-xl text-center text-3xl font-semibold tracking-tight text-zinc-100 sm:text-4xl">
                What would you like to <span className="text-violet-300">work through?</span>
              </h1>
              <p className="mx-auto mt-3 max-w-md text-center text-sm leading-6 text-zinc-400">Ask a question, explore an idea, or take the first step on something new.</p>

              <div className="mt-9 grid gap-2.5 sm:grid-cols-2">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => onSuggestionClick(suggestion)}
                    disabled={isLoading}
                    className="group flex min-h-14 items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#19191e] px-4 py-3 text-left text-sm text-zinc-300 transition hover:border-violet-400/30 hover:bg-violet-400/[0.05] hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300"
                  >
                    <span>{suggestion}</span>
                    <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-violet-300" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      <path d="M5 12h14m-6-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6 pb-6" aria-live="polite">
              {messages.map((message) => (
                <article key={message.id} className={`flex gap-3 sm:gap-4 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <div className={`grid size-8 shrink-0 place-items-center rounded-xl text-xs font-semibold ${message.role === 'assistant' ? 'bg-violet-500/15 text-violet-300' : 'bg-zinc-700 text-zinc-200'}`} aria-hidden="true">
                    {message.role === 'assistant' ? <SparkleIcon /> : 'Y'}
                  </div>
                  <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 sm:max-w-[78%] ${message.role === 'user' ? 'bg-violet-500 text-white' : 'border border-white/[0.06] bg-[#19191e] text-zinc-300'}`}>
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  </div>
                </article>
              ))}
              {isLoading && (
                <div className="flex items-center gap-3 sm:gap-4" role="status" aria-label="Clove is replying">
                  <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-300">
                    <SparkleIcon />
                  </div>
                  <div className="flex items-center gap-1.5 rounded-2xl border border-white/[0.06] bg-[#19191e] px-4 py-4">
                    <span className="size-1.5 animate-pulse rounded-full bg-violet-300" />
                    <span className="size-1.5 animate-pulse rounded-full bg-violet-300 [animation-delay:150ms]" />
                    <span className="size-1.5 animate-pulse rounded-full bg-violet-300 [animation-delay:300ms]" />
                    <span className="sr-only">Clove is thinking</span>
                  </div>
                </div>
              )}
              {error && (
                <div className="ml-11 flex flex-wrap items-center gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3 text-sm text-rose-200 sm:ml-12" role="alert">
                  <span>{error}</span>
                  <button type="button" onClick={onRetry} className="font-semibold text-rose-100 underline decoration-rose-300/50 underline-offset-4 hover:text-white">
                    Try again
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

export default ChatWindow
