function SparkleMark() {
  return (
    <span className="grid size-9 place-items-center rounded-xl bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/20" aria-hidden="true">
      <svg viewBox="0 0 24 24" className="size-5 fill-current">
        <path d="M12 2.8 14.2 9.8 21.2 12l-7 2.2-2.2 7-2.2-7L2.8 12l7-2.2L12 2.8Z" />
      </svg>
    </span>
  )
}

function Sidebar({ onNewChat }) {
  return (
    <aside className="flex h-full w-[60px] shrink-0 flex-col border-r border-white/[0.07] bg-[#151518] px-2 py-5 sm:w-[260px] sm:px-5">
      <div className="flex items-center justify-center gap-3 sm:justify-start">
        <SparkleMark />
        <span className="hidden text-lg font-semibold tracking-tight sm:inline">Clove<span className="text-violet-300">.</span></span>
      </div>

      <button
        type="button"
        onClick={onNewChat}
        className="mt-9 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-2 text-sm font-semibold text-white shadow-lg shadow-violet-950/20 transition hover:bg-violet-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 sm:justify-start sm:px-3"
        aria-label="Start a new chat"
      >
        <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
        <span className="hidden sm:inline">New chat</span>
      </button>

      <nav aria-label="Main navigation" className="mt-8 space-y-1">
        <p className="mb-3 hidden px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500 sm:block">Workspace</p>
        <a href="#chat" aria-current="page" title="Chat" className="flex h-10 items-center justify-center gap-3 rounded-lg bg-white/[0.06] px-3 text-sm font-medium text-zinc-100 sm:justify-start">
          <svg viewBox="0 0 24 24" className="size-[18px] shrink-0 text-violet-300" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.8-3.1A7.5 7.5 0 1 1 20 11.5Z" strokeLinejoin="round" />
          </svg>
          <span className="hidden sm:inline">Chat</span>
        </a>
        <button type="button" title="Explore" className="flex h-10 w-full items-center justify-center gap-3 rounded-lg px-3 text-sm text-zinc-400 transition hover:bg-white/[0.04] hover:text-zinc-200 sm:justify-start">
          <svg viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" /><path d="m14.9 9.1-1.8 4-4 1.8 1.8-4 4-1.8Z" strokeLinejoin="round" />
          </svg>
          <span className="hidden sm:inline">Explore</span>
        </button>
      </nav>

      <div className="mt-auto hidden rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 sm:block">
        <p className="text-xs font-medium text-zinc-300">A little space to think</p>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">Your ideas, questions and next steps start here.</p>
      </div>
    </aside>
  )
}

export default Sidebar
