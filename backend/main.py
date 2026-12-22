import logging
import os
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from groq import APIConnectionError, APIStatusError, AsyncGroq, RateLimitError
from pydantic import BaseModel, Field, field_validator

load_dotenv(Path(__file__).with_name(".env"))

logger = logging.getLogger(__name__)
MODEL_NAME = "openai/gpt-oss-20b"
SYSTEM_PROMPT = (
    "You are Clove AI, a helpful and thoughtful assistant. "
    "Answer clearly and accurately, use plain language, and organize "
    "complicated answers into useful steps. Use plain text without Markdown "
    "or LaTeX formatting. For calculations, write the result with ordinary "
    "digits and commas. Ask a concise follow-up question when important "
    "context is missing."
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
    content: str = Field(min_length=1, max_length=12_000)

    @field_validator("content")
    @classmethod
    def content_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message content cannot be blank.")
        return value


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=12_000)
    history: list[ChatHistoryMessage] = Field(default_factory=list, max_length=40)

    @field_validator("message")
    @classmethod
    def message_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message cannot be blank.")
        return value


class ChatResponse(BaseModel):
    reply: str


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

    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    messages.extend(message.model_dump() for message in request.history)
    messages.append({"role": "user", "content": request.message})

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
