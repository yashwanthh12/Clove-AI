from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(
    title="Clove AI API",
    description="Backend API for Clove AI",
    version="1.0.0",
)


class ChatRequest(BaseModel):
    message: str


class ChatResponse(BaseModel):
    reply: str


@app.get("/")
def home():
    return {
        "message": "Welcome to Clove AI API!",
        "status": "running",
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}


@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    user_message = request.message

    return ChatResponse(
        reply=f"Clove AI received your message: {user_message}"
    )
