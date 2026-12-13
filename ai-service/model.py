import json
import os

from fastapi import HTTPException
from google.genai.errors import APIError
from langchain_google_genai import ChatGoogleGenerativeAI


def generate(schema, instruction, payload):
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(503, detail={"code": "gemini_key_missing"})
    try:
        model = ChatGoogleGenerativeAI(
            model=os.getenv("AI_MODEL") or "gemini-3.5-flash-lite",
            api_key=api_key,
            vertexai=False,
            timeout=20,
            max_retries=0,
        )
        result = model.with_structured_output(schema.model_json_schema(), method="json_schema").invoke(
            [("system", instruction), ("human", json.dumps(payload, default=str))]
        )
        return schema.model_validate(result)
    except Exception as exc:
        provider_error = exc if isinstance(exc, APIError) else exc.__cause__
        status = provider_error.code if isinstance(provider_error, APIError) else None
        if status == 429:
            raise HTTPException(429, detail={"code": "gemini_quota"}) from exc
        if status in (401, 403) or (status == 400 and getattr(provider_error, "reason", None) == "API_KEY_INVALID"):
            raise HTTPException(502, detail={"code": "gemini_key_rejected"}) from exc
        if status == 404:
            raise HTTPException(502, detail={"code": "gemini_model_missing"}) from exc
        raise HTTPException(502, detail={"code": "gemini_response_failed"}) from exc
