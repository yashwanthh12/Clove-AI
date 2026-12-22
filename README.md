# Clove AI

Clove AI is a chat application with a React and Vite frontend and a FastAPI backend. The backend sends chat requests to Groq's `openai/gpt-oss-20b` model. The Groq API key is read by the backend from `backend/.env`; it is never placed in the frontend.

## Project structure

```text
clove-ai/
├── backend/
│   ├── main.py          # FastAPI routes and Groq integration
│   ├── requirements.txt # Python backend packages
│   └── .env             # Local Groq API key; do not commit
├── public/              # Static frontend assets
├── src/
│   ├── components/      # Sidebar, chat window, and message input
│   ├── App.jsx          # Chat state and API requests
│   ├── index.css        # Global styles and Tailwind theme
│   └── main.jsx         # React entry point
├── index.html
└── package.json
```

## Requirements

- Node.js and npm
- Python 3.13 or newer
- A Groq API key

## Setup

### Frontend

From the project root (`clove-ai/`):

```bash
npm install
```

### Backend

From the project root, create and activate the backend virtual environment, then install its dependencies.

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

Terminal 2, from the project root (`clove-ai/`):

```bash
npm run dev
```

Open the Vite URL shown in the terminal, normally `http://localhost:5173`. FastAPI's interactive API documentation is at `http://127.0.0.1:8000/docs`.

FastAPI CORS is configured for `http://localhost:5173`. If you open Vite using a different host or port, update the allowed origin in `backend/main.py` to match.

## Chat API

The frontend sends `POST /chat` requests to `http://localhost:8000/chat`:

```json
{
  "message": "What is a React component?",
  "history": [
    { "role": "user", "content": "I'm learning frontend development." },
    { "role": "assistant", "content": "I can explain the basics." }
  ]
}
```

The response contains the model-generated reply:

```json
{
  "reply": "A React component is a reusable piece of interface..."
}
```

Conversation history is held in the frontend and sent with each message so Groq can respond with context. **New Chat** clears that history. Conversations are not saved after the page is refreshed.

## Useful commands

Run these from the project root:

```bash
npm run dev    # Start the frontend development server
npm run build  # Create a production frontend build
npm run lint   # Run Oxlint
npm run preview # Preview the production build locally
```

To check the backend health endpoint, open `http://127.0.0.1:8000/health`; it should return `{"status":"healthy"}`.

## Troubleshooting

- **Frontend cannot connect:** make sure FastAPI is running on port 8000 and Vite is running on port 5173.
- **AI service is not configured:** check that `backend/.env` exists and contains a non-empty `GROQ_API_KEY` entry, then restart FastAPI.
- **CORS error:** use `http://localhost:5173` or add the exact frontend origin to the allowlist in `backend/main.py`.
- **Dependencies are missing:** activate `backend/.venv` and run `python -m pip install -r requirements.txt` from `backend/`.

## Current scope

The app includes a responsive chat UI, request loading and error states, and non-streaming Groq responses. It does not currently include authentication, databases, saved conversations, file uploads, or retrieval-augmented generation (RAG).
