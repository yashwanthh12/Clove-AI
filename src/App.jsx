import { useEffect, useRef, useState } from 'react'
import ChatWindow from './components/ChatWindow.jsx'
import MessageInput from './components/MessageInput.jsx'
import Sidebar from './components/Sidebar.jsx'
import { prepareChatHistory } from './chatContext.js'
import { readSseEvents } from './chatStream.js'
import { createChatDisplayQueue } from './chatDisplayQueue.js'


function App() {
  const [messages, setMessages] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [failedRequest, setFailedRequest] = useState(null)
  const requestVersion = useRef(0)
  const isSendingRef = useRef(false)
  const activeRequestRef = useRef(null)
  const displayQueueRef = useRef(null)
  const [contextNotice, setContextNotice] = useState('')
  const [streamingMessageId, setStreamingMessageId] = useState(null)
  const [streamingContent, setStreamingContent] = useState('')

  useEffect(() => () => {
    requestVersion.current += 1
    activeRequestRef.current?.abort()
    displayQueueRef.current?.cancel()
  }, [])

  function flushDisplayQueue() {
    displayQueueRef.current?.flush()
    displayQueueRef.current = null
    setStreamingMessageId(null)
    setStreamingContent('')
  }

  function sendMessage(text, { retry = false } = {}) {
    const content = text.trim()
    if (!content || isSendingRef.current) return false

    const version = requestVersion.current
    if (retry && !failedRequest) return false
    const preparedHistory = retry
      ? { history: failedRequest.history, contextNotice: failedRequest.contextNotice }
      : prepareChatHistory(messages)
    const { history, contextNotice: nextContextNotice } = preparedHistory
    const assistantId = retry ? failedRequest.assistantId : crypto.randomUUID()

    flushDisplayQueue()

    if (!retry) {
      setMessages((currentMessages) => [
        ...currentMessages,
        { id: crypto.randomUUID(), role: 'user', content },
        { id: assistantId, role: 'assistant', content: '' },
      ])
    } else {
      setMessages((currentMessages) => currentMessages.map((message) => (
        message.id === assistantId ? { ...message, content: '' } : message
      )))
    }

    setStreamingMessageId(assistantId)
    setStreamingContent('')
    const displayQueue = createChatDisplayQueue({
      onUpdate: (visibleText) => {
        if (version === requestVersion.current) setStreamingContent(visibleText)
      },
      onDrain: () => {
        if (version !== requestVersion.current) return
        if (displayQueueRef.current === displayQueue) displayQueueRef.current = null
        setStreamingMessageId((currentId) => currentId === assistantId ? null : currentId)
      },
    })
    displayQueueRef.current = displayQueue

    const abortController = new AbortController()
    activeRequestRef.current = abortController
    isSendingRef.current = true
    setIsLoading(true)
    setError('')
    setFailedRequest(null)
    setContextNotice(nextContextNotice)

    async function runRequest() {
      let reply = ''
      try {
        const response = await fetch('http://localhost:8000/chat/stream', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
          },
          body: JSON.stringify({ message: content, history }),
          signal: abortController.signal,
        })
        if (version !== requestVersion.current) return

        if (!response.ok) {
          let message = 'Clove could not reply. Please try again.'
          try {
            const data = await response.json()
            if (typeof data.detail === 'string') message = data.detail
          } catch {
            // Keep the user-facing fallback when the server did not return JSON.
          }
          throw new Error(message)
        }

        const contentType = response.headers.get('content-type') ?? ''
        if (!contentType.toLowerCase().startsWith('text/event-stream')) {
          throw new Error('Clove returned an unexpected response. Please try again.')
        }
        if (!response.body) throw new Error('Clove returned an empty stream. Please try again.')

        let completed = false
        for await (const event of readSseEvents(response.body)) {
          if (version !== requestVersion.current) return

          if (event.event === 'delta') {
            if (typeof event.data?.text !== 'string') {
              throw new Error('Clove returned an invalid text event. Please try again.')
            }
            reply += event.data.text
            displayQueue.enqueue(event.data.text)
          } else if (event.event === 'done') {
            completed = true
          } else if (event.event === 'error') {
            throw new Error(
              typeof event.data?.message === 'string'
                ? event.data.message
                : 'Clove could not finish the reply. Please try again.',
            )
          }
        }

        if (!completed) throw new Error('The reply stream ended early. Please try again.')
        if (!reply.trim()) throw new Error('Clove returned an empty reply. Please try again.')
        setMessages((currentMessages) => currentMessages.map((message) => (
          message.id === assistantId ? { ...message, content: reply } : message
        )))
        displayQueue.finish()
      } catch (requestError) {
        if (version !== requestVersion.current || requestError.name === 'AbortError') return
        setMessages((currentMessages) => currentMessages.map((message) => (
          message.id === assistantId ? { ...message, content: reply } : message
        )))
        displayQueue.finish()
        setError(
          requestError instanceof TypeError
            ? 'Could not connect to Clove. Check that the FastAPI server is running, then try again.'
            : requestError.message || 'Clove could not reply just now. Please try again.',
        )
        setFailedRequest({ message: content, history, contextNotice: nextContextNotice, assistantId })
      } finally {
        if (version === requestVersion.current) {
          activeRequestRef.current = null
          isSendingRef.current = false
          setIsLoading(false)
        }
      }
    }

    void runRequest()
    return true
  }

  function startNewChat() {
    requestVersion.current += 1
    activeRequestRef.current?.abort()
    activeRequestRef.current = null
    displayQueueRef.current?.cancel()
    displayQueueRef.current = null
    isSendingRef.current = false
    setMessages([])
    setIsLoading(false)
    setError('')
    setFailedRequest(null)
    setContextNotice('')
    setStreamingMessageId(null)
    setStreamingContent('')
  }

  return (
    <div className="flex h-dvh min-h-0 overflow-hidden bg-[#0D0D12] text-zinc-100">
      <Sidebar onNewChat={startNewChat} />
      <main className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
        <ChatWindow
          messages={messages}
          isLoading={isLoading}
          error={error}
          contextNotice={contextNotice}
          streamingMessageId={streamingMessageId}
          streamingContent={streamingContent}
          onRetry={() => sendMessage(failedRequest?.message ?? '', { retry: true })}
        />
        <MessageInput onSend={sendMessage} isLoading={isLoading} />
      </main>
    </div>
  )
}

export default App
