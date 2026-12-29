// Keep these request limits in sync with the matching constants in backend/main.py.
export const MAX_CHAT_MESSAGE_CHARACTERS = 12_000
export const MAX_HISTORY_MESSAGES = 40
export const MAX_HISTORY_CHARACTERS = 48_000

const omittedMiddle = '\n\n[Middle of this long message omitted from the context sent to Clove.]\n\n'
const contextNotice = 'Some older or very long messages were left out or shortened in the context sent to Clove. They remain visible here, so restate key details if needed.'

function fitHistoryContent(content) {
  if (content.length <= MAX_CHAT_MESSAGE_CHARACTERS) {
    return { content, shortened: false }
  }

  const availableCharacters = MAX_CHAT_MESSAGE_CHARACTERS - omittedMiddle.length
  const beginningLength = Math.ceil(availableCharacters / 2)
  const endingLength = availableCharacters - beginningLength

  return {
    content: `${content.slice(0, beginningLength)}${omittedMiddle}${content.slice(-endingLength)}`,
    shortened: true,
  }
}

export function prepareChatHistory(messages) {
  const history = []
  let historyCharacters = 0
  let shortenedMessages = 0

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (history.length >= MAX_HISTORY_MESSAGES) break

    const message = messages[index]
    const fitted = fitHistoryContent(message.content)
    if (historyCharacters + fitted.content.length > MAX_HISTORY_CHARACTERS) break

    history.push({ role: message.role, content: fitted.content })
    historyCharacters += fitted.content.length
    if (fitted.shortened) shortenedMessages += 1
  }

  history.reverse()
  const omittedMessages = messages.length - history.length

  return {
    history,
    contextNotice: omittedMessages > 0 || shortenedMessages > 0 ? contextNotice : '',
  }
}
