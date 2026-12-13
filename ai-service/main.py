import os

from dotenv import load_dotenv
from fastapi import FastAPI

from event_filters import router as filters_router
from organizer_qa import router as questions_router

load_dotenv()
app = FastAPI(title="Event Booking AI")
app.include_router(filters_router)
app.include_router(questions_router)


@app.get("/health")
def health():
    return {"status": "ok", "model_configured": bool(os.getenv("GEMINI_API_KEY"))}
