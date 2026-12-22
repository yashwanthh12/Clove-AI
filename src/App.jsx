import { useRef, useState } from 'react'
import ChatWindow from './components/ChatWindow.jsx'
import MessageInput from './components/MessageInput.jsx'
import Sidebar from './components/Sidebar.jsx'


function App() {
  const [messages, setMessages] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [failedRequest, setFailedRequest] = useState(null)
  const requestVersion = useRef(0)

  async function sendMessage(text, { retry = false } = {}) {
    const content = text.trim()
    if (!content || isLoading) return

    const version = requestVersion.current
    const history = retry
      ? (failedRequest?.history ?? [])
      : messages.map(({ role, content }) => ({ role, content }))

    if (!retry) {
      setMessages((currentMessages) => [
        ...currentMessages,
        { id: crypto.randomUUID(), role: 'user', content },
      ])
    }

    setIsLoading(true)
    setError('')
    setFailedRequest(null)

    try {
      const response = await fetch('http://localhost:8000/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ message: content, history }),
      })
      if (version !== requestVersion.current) return

      const data = await response.json()
      if (!response.ok) {
        setError(typeof data.detail === 'string' ? data.detail : 'Clove could not reply. Please try again.')
        setFailedRequest({ message: content, history })
        return
      }
      if (typeof data.reply !== 'string' || !data.reply.trim()) {
        throw new Error('The chat service returned an invalid response.')
      }

      setMessages((currentMessages) => [
        ...currentMessages,
        { id: crypto.randomUUID(), role: 'assistant', content: data.reply },
      ])
    } catch (requestError) {
      if (version !== requestVersion.current) return
      setError(
        requestError instanceof TypeError
          ? 'Could not connect to Clove. Check that the FastAPI server is running, then try again.'
          : 'Clove could not reply just now. Please try again.',
      )
      setFailedRequest({ message: content, history })
    } finally {
      if (version === requestVersion.current) setIsLoading(false)
    }
  }

  function startNewChat() {
    requestVersion.current += 1
    setMessages([])
    setIsLoading(false)
    setError('')
    setFailedRequest(null)
  }

  return (
    <div className="flex h-dvh min-h-0 overflow-hidden bg-[#0D0D12] text-zinc-100">
      <Sidebar onNewChat={startNewChat} />
      <main className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
        <ChatWindow
          messages={messages}
          isLoading={isLoading}
          error={error}
          onRetry={() => sendMessage(failedRequest?.message ?? '', { retry: true })}
        />
        <MessageInput onSend={sendMessage} isLoading={isLoading} />
      </main>
    </div>
  )
}

export default App
