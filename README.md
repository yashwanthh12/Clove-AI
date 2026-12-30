# Clove AI

Clove AI is a chat application with a React and Vite frontend and a FastAPI backend. The backend sends requests to Groq's `openai/gpt-oss-20b` model. Replies stream to the frontend over Server-Sent Events (SSE). The Groq API key is loaded by the backend from `backend/.env` and is never placed in frontend code.

## Project structure

```text
clove-ai/
  backend/
    main.py                  # FastAPI routes, validation, and Groq integration
    requirements.txt         # Backend Python packages
    tests/
      test_streaming.py      # Streaming endpoint tests
  public/                    # Static frontend assets
  src/
    components/              # Sidebar, chat window, and message input
    App.jsx                  # Chat state, streaming requests, retry, and cancellation
    App.test.jsx             # Frontend streaming behavior tests
    chatDisplayQueue.js      # Ordered typewriter display queue
    chatDisplayQueue.test.js # Display queue ordering and cancellation tests
    chatContext.js           # Conversation history limits and preparation
    chatMarkdown.js          # Markdown handling for power notation
    chatStream.js            # SSE byte decoding and event parsing
    chatStream.test.js       # SSE parser tests
    index.css                # Global styles and Tailwind theme
    main.jsx                 # React entry point
  index.html
  package.json
  package-lock.json
```

## Requirements

- Node.js and npm
- Python 3.13 or newer
- A Groq API key

## Setup

### Frontend

Run these commands from the project directory (`clove-ai/`):

```bash
npm install
```

### Backend

From `clove-ai/`, create and activate the backend virtual environment, then install its dependencies.

PowerShell:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Create `backend/.env` and add your key:

```env
GROQ_API_KEY=your_groq_api_key_here
```

Keep the real key private. `backend/.env` is excluded by `.gitignore`. Do not put the key in React code or a Vite environment variable.

## Run the application

Run the backend and frontend in separate terminals.

Terminal 1, from `clove-ai/backend/` with the virtual environment active:

```powershell
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Terminal 2, from `clove-ai/`:

```bash
npm run dev
```

Open the Vite URL shown in the terminal, normally `http://localhost:5173`. FastAPI's interactive API documentation is at `http://127.0.0.1:8000/docs`.

FastAPI CORS allows `http://localhost:5173`. If Vite uses a different host or port, update the allowed origin in `backend/main.py` to match.

## Chat endpoints

Both endpoints accept a JSON POST body with a current message and optional conversation history:

```json
{
  "message": "What is a React component?",
  "history": [
    { "role": "user", "content": "I'm learning frontend development." },
    { "role": "assistant", "content": "I can explain the basics." }
  ]
}
```

### `POST /chat`

The original endpoint returns one complete JSON response:

```json
{
  "reply": "A React component is a reusable piece of interface..."
}
```

### `POST /chat/stream`

The streaming endpoint returns `text/event-stream`. Each SSE event has an event name and JSON data. Text arrives in `delta` events, then a successful reply ends with `done`:

```text
event: delta
data: {"text":"A React component"}

event: delta
data: {"text":" is a reusable piece of interface."}

event: done
data: {"finish_reason":"stop"}

```

If a problem happens after streaming starts, the endpoint sends an `error` event with a user-facing message. Errors before the stream starts use a normal HTTP error response.

You can inspect the stream from PowerShell with `curl.exe`:

```powershell
curl.exe -N -X POST http://127.0.0.1:8000/chat/stream `
  -H "Content-Type: application/json" `
  -d '{ "message": "Explain SSE in two sentences.", "history": [] }'
```

`-N` disables curl's output buffering so events appear as they arrive. The backend must be running and configured with a valid key in `backend/.env`.

## Conversation behavior

- The full conversation remains visible in the frontend; it is not saved after a page refresh.
- Requests include up to 40 recent history messages and a 48,000-character history budget. Individual request messages are limited to 12,000 characters.
- If history needs to be shortened, the frontend preserves the beginning and end of long messages, marks the omitted middle in the request copy, and displays a notice. The visible transcript remains unchanged.
- New Chat aborts an active stream and prevents its late response from appearing in the new conversation.
- Try Again reuses the original message and history from the failed request.
- Assistant replies render Markdown, including GitHub-style tables. Tables scroll horizontally on narrow screens, and raw HTML is skipped by the renderer.
- Incoming text is displayed through a small ordered queue so rapid SSE chunks appear progressively. The queue drains after completion and is cleared when a conversation is cancelled or switched.

## Tests and useful commands

Run frontend commands from `clove-ai/`:

```bash
npm test         # Frontend SSE parser and chat behavior tests
npm run lint     # Run Oxlint
npm run build    # Create a production frontend build
npm run preview  # Preview the production build locally
```

Run backend tests from `clove-ai/backend/` with the virtual environment active:

```powershell
python -m unittest discover -s tests -v
```

The backend tests mock Groq and do not need a live API request. Frontend tests use mocked SSE streams.

To check the backend health endpoint, open `http://127.0.0.1:8000/health`; it should return `{"status":"healthy"}`.

## Troubleshooting

- **Frontend does not start:** run the frontend command from `clove-ai/`, where its `package.json` defines the Vite scripts.
- **Frontend cannot connect:** make sure FastAPI is running on port 8000 and Vite is running on port 5173.
- **AI service is not configured:** check that `backend/.env` contains a non-empty `GROQ_API_KEY` entry, then restart FastAPI.
- **CORS error:** open Vite using `http://localhost:5173`, or add the exact frontend origin to the allowlist in `backend/main.py`.
- **Dependencies are missing:** run `npm install` from `clove-ai/`. For backend packages, activate `backend/.venv` and run `python -m pip install -r requirements.txt` from `backend/`.

## Current scope

Clove AI has a responsive chat UI, streamed Groq replies, bounded in-memory conversation history, Markdown rendering, retry handling, and request cancellation. It does not currently include authentication, a database, saved conversations, file uploads, or retrieval-augmented generation (RAG).
