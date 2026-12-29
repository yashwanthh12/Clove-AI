import asyncio
import json
import logging
import os
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from groq import APIConnectionError, APIStatusError, AsyncGroq, RateLimitError
from pydantic import BaseModel, Field, field_validator, model_validator

load_dotenv(Path(__file__).with_name(".env"))

logger = logging.getLogger(__name__)
MODEL_NAME = "openai/gpt-oss-20b"
# Keep these request limits in sync with src/chatContext.js.
MAX_CHAT_MESSAGE_CHARACTERS = 12_000
MAX_HISTORY_MESSAGES = 40
MAX_HISTORY_CHARACTERS = 48_000
SYSTEM_PROMPT = (
    "You are Clove AI, a helpful and thoughtful assistant. "
    "Answer clearly and accurately, use plain language, and organize "
    "complicated answers into useful steps. Use Markdown when it improves "
    "readability, and preserve code and mathematical notation. For calculations, "
    "write the result with ordinary digits and commas. Ask a concise follow-up "
    "question when important context is missing."
)

app = FastAPI(
    title="Clove AI API",
    description="Backend API for Clove AI",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


class ChatHistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_CHAT_MESSAGE_CHARACTERS)

    @field_validator("content")
    @classmethod
    def content_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message content cannot be blank.")
        return value


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=MAX_CHAT_MESSAGE_CHARACTERS)
    history: list[ChatHistoryMessage] = Field(
        default_factory=list, max_length=MAX_HISTORY_MESSAGES
    )

    @field_validator("message")
    @classmethod
    def message_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message cannot be blank.")
        return value

    @model_validator(mode="after")
    def history_must_fit_character_budget(self) -> "ChatRequest":
        history_characters = sum(len(item.content) for item in self.history)
        if history_characters > MAX_HISTORY_CHARACTERS:
            raise ValueError("Conversation history is too large.")
        return self


class ChatResponse(BaseModel):
    reply: str


def build_groq_messages(request: ChatRequest) -> list[dict[str, str]]:
    """Build the shared system, history, and current-message payload."""
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    messages.extend(message.model_dump() for message in request.history)
    messages.append({"role": "user", "content": request.message})
    return messages


def encode_sse_event(event: str, data: dict[str, str]) -> str:
    encoded_data = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    return f"event: {event}\ndata: {encoded_data}\n\n"


async def close_groq_resources(stream, client: AsyncGroq) -> None:
    try:
        if stream is not None:
            try:
                await stream.close()
            except Exception:
                logger.exception("Could not close the Groq response stream cleanly.")
    finally:
        try:
            await client.close()
        except Exception:
            logger.exception("Could not close the Groq client cleanly.")


async def stream_groq_events(stream, client: AsyncGroq):
    has_output = False
    finish_reason = "stop"

    try:
        async for chunk in stream:
            if not chunk.choices:
                continue

            choice = chunk.choices[0]
            content = choice.delta.content
            if isinstance(content, str) and content:
                has_output = True
                yield encode_sse_event("delta", {"text": content})

            if choice.finish_reason:
                finish_reason = choice.finish_reason

        if not has_output:
            yield encode_sse_event(
                "error",
                {"message": "Clove could not create a reply. Please try again."},
            )
            return

        yield encode_sse_event("done", {"finish_reason": finish_reason})
    except asyncio.CancelledError:
        logger.info("Chat stream cancelled after the client disconnected.")
        raise
    except RateLimitError:
        logger.warning("Groq rate limit reached during a chat stream.")
        yield encode_sse_event(
            "error", {"message": "Clove is busy right now. Please try again shortly."}
        )
    except (APIConnectionError, APIStatusError):
        logger.exception("Groq streaming request failed after streaming began.")
        yield encode_sse_event(
            "error", {"message": "Clove could not reach the AI service. Please try again."}
        )
    except Exception:
        logger.exception("Unexpected error while reading a Groq chat stream.")
        yield encode_sse_event(
            "error", {"message": "Clove could not reply right now. Please try again."}
        )
    finally:
        await close_groq_resources(stream, client)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    _request: Request, _exception: RequestValidationError
) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={"detail": "Invalid chat request. Check the message and history."},
    )


@app.get("/")
async def home():
    return {
        "message": "Welcome to Clove AI API!",
        "status": "running",
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


@app.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest) -> ChatResponse:
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        return JSONResponse(
            status_code=503,
            content={"detail": "The AI service is not configured."},
        )

    messages = build_groq_messages(request)

    client = AsyncGroq(api_key=api_key)
    try:
        completion = await client.chat.completions.create(
            model=MODEL_NAME,
            messages=messages,
        )
        reply = completion.choices[0].message.content
        if not reply:
            logger.warning("Groq returned an empty assistant response.")
            return JSONResponse(
                status_code=502,
                content={"detail": "Clove could not create a reply. Please try again."},
            )
        return ChatResponse(reply=reply)
    except RateLimitError:
        logger.warning("Groq rate limit reached.")
        return JSONResponse(
            status_code=503,
            content={"detail": "Clove is busy right now. Please try again shortly."},
        )
    except (APIConnectionError, APIStatusError):
        logger.exception("Groq request failed.")
        return JSONResponse(
            status_code=502,
            content={"detail": "Clove could not reach the AI service. Please try again."},
        )
    except Exception:
        logger.exception("Unexpected error while generating a chat response.")
        return JSONResponse(
            status_code=500,
            content={"detail": "Clove could not reply right now. Please try again."},
        )
    finally:
        await client.close()


@app.post("/chat/stream")
async def chat_stream(request: ChatRequest):
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        return JSONResponse(
            status_code=503,
            content={"detail": "The AI service is not configured."},
        )

    client = None
    stream = None
    try:
        client = AsyncGroq(api_key=api_key)
        stream = await client.chat.completions.create(
            model=MODEL_NAME,
            messages=build_groq_messages(request),
            stream=True,
        )
    except asyncio.CancelledError:
        if client is not None:
            await close_groq_resources(stream, client)
        raise
    except RateLimitError:
        logger.warning("Groq rate limit reached before a chat stream started.")
        if client is not None:
            await close_groq_resources(stream, client)
        return JSONResponse(
            status_code=503,
            content={"detail": "Clove is busy right now. Please try again shortly."},
        )
    except (APIConnectionError, APIStatusError):
        logger.exception("Groq could not start a chat stream.")
        if client is not None:
            await close_groq_resources(stream, client)
        return JSONResponse(
            status_code=502,
            content={"detail": "Clove could not reach the AI service. Please try again."},
        )
    except Exception:
        logger.exception("Unexpected error while starting a Groq chat stream.")
        if client is not None:
            await close_groq_resources(stream, client)
        return JSONResponse(
            status_code=500,
            content={"detail": "Clove could not reply right now. Please try again."},
        )

    return StreamingResponse(
        stream_groq_events(stream, client),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
