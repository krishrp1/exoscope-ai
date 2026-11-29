"""Structured JSON errors: every failure is {"error": {"code", "message", "details"}}."""
from __future__ import annotations

import logging
import time
from collections import defaultdict, deque

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("exoscope.api")


class ApiError(Exception):
    def __init__(self, status_code: int, code: str, message: str, details: dict | list | None = None):
        super().__init__(message)
        self.status_code, self.code, self.message, self.details = status_code, code, message, details


def error_body(code: str, message: str, details=None) -> dict:
    return {"error": {"code": code, "message": message, "details": details}}


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(_: Request, exc: ApiError):
        return JSONResponse(error_body(exc.code, exc.message, exc.details), status_code=exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        details = [{"field": ".".join(str(p) for p in e["loc"] if p != "body"), "message": e["msg"]}
                   for e in exc.errors()]
        return JSONResponse(error_body("validation_error", "The request is not valid.", details), status_code=422)

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException):
        code = {404: "not_found", 405: "method_not_allowed"}.get(exc.status_code, "http_error")
        return JSONResponse(error_body(code, str(exc.detail)), status_code=exc.status_code)

    # shortcut: in-memory per-process limiter (one free-tier worker); use Redis if you scale out.
    hits: dict[str, deque] = defaultdict(deque)

    @app.middleware("http")
    async def _rate_limit(request: Request, call_next):
        if request.method == "POST" and request.url.path.startswith("/api/predict"):
            from .settings import get_settings
            limit = get_settings().predict_per_minute
            # The last X-Forwarded-For hop is the one our hosting proxy added; earlier hops are whatever
            # the caller sent, so keying on the first let a script dodge the limit by faking it.
            ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "?")).split(",")[-1].strip()
            q, now = hits[ip], time.monotonic()
            while q and now - q[0] > 60:
                q.popleft()
            if len(q) >= limit:
                return JSONResponse(error_body("rate_limited", f"Limit is {limit} predictions per minute. Try again shortly."),
                                    status_code=429, headers={"Retry-After": "30"})
            q.append(now)
            if len(hits) > 5000:  # bound memory: drop idle clients
                for k in [k for k, v in hits.items() if not v or now - v[-1] > 60]:
                    del hits[k]
        return await call_next(request)

    # Unexpected errors are caught in a middleware that sits inside the CORS middleware, so that the
    # JSON 500 still carries CORS headers and a browser can read it. (A plain exception handler for
    # Exception runs outside CORS.) Call install_error_handlers() before adding CORSMiddleware.
    @app.middleware("http")
    async def _unhandled(request: Request, call_next):
        try:
            return await call_next(request)
        except Exception:
            logger.exception("unhandled error on %s %s", request.method, request.url.path)
            return JSONResponse(error_body("internal_error", "Unexpected server error. See the server log."),
                                status_code=500)
