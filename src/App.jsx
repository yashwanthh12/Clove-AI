import { useRef, useState } from 'react'
import ChatWindow from './components/ChatWindow.jsx'
import MessageInput from './components/MessageInput.jsx'
import Sidebar from './components/Sidebar.jsx'

const suggestions = [
  'Explain a complex topic simply',
  'Help me brainstorm an idea',
  'Write a clear, thoughtful email',
  'Plan a productive week',
]

async function mockChatRequest({ message, conversation_id }) {
  // Keep the same request and response shape planned for POST /chat.
  await new Promise((resolve) => window.setTimeout(resolve, 650))
  const topic = message.trim().replace(/[.!?]+$/, '')
  return {
    reply: `Here's a helpful starting point for "${topic}": break it into a few clear steps, identify what matters most, and tackle one piece at a time. If you share a little more context, I can make this answer more specific.`,
    conversation_id: conversation_id ?? crypto.randomUUID(),
  }
}

function App() {
  const [messages, setMessages] = useState([])
  const [conversationId, setConversationId] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [failedMessage, setFailedMessage] = useState('')
  const requestVersion = useRef(0)

  async function sendMessage(text, { retry = false } = {}) {
    const content = text.trim()
    if (!content || isLoading) return

    const version = requestVersion.current
    const activeConversationId = conversationId ?? crypto.randomUUID()
    if (!retry) {
      setMessages((currentMessages) => [
        ...currentMessages,
        { id: crypto.randomUUID(), role: 'user', content },
      ])
    }

    setIsLoading(true)
    setError('')
    setFailedMessage('')

    try {
      const response = await mockChatRequest({
        message: content,
        conversation_id: activeConversationId,
      })
      if (version !== requestVersion.current) return

      setConversationId(response.conversation_id)
      setMessages((currentMessages) => [
        ...currentMessages,
        { id: crypto.randomUUID(), role: 'assistant', content: response.reply },
      ])
    } catch {
      if (version !== requestVersion.current) return
      setError('Clove could not reply just now. Please try again.')
      setFailedMessage(content)
    } finally {
      if (version === requestVersion.current) setIsLoading(false)
    }
  }

  function startNewChat() {
    requestVersion.current += 1
    setMessages([])
    setConversationId(null)
    setIsLoading(false)
    setError('')
    setFailedMessage('')
  }

  return (
    <div className="flex h-dvh min-h-0 overflow-hidden bg-[#0D0D12] text-zinc-100">
      <Sidebar onNewChat={startNewChat} />
      <main className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
        <ChatWindow
          messages={messages}
          suggestions={suggestions}
          onSuggestionClick={sendMessage}
          isLoading={isLoading}
          error={error}
          onRetry={() => sendMessage(failedMessage, { retry: true })}
        />
        <MessageInput onSend={sendMessage} isLoading={isLoading} />
      </main>
    </div>
  )
}

export default App
