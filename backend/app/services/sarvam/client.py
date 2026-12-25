"""Central HTTP client for official Sarvam AI REST APIs (docs.sarvam.ai).

Security & Reliability:
  - Reads SARVAM_API_KEY strictly from Settings (never hardcoded, never logged).
  - Supports sync and async calls without blocking callers.
  - Enforces timeouts and bounded retries only for transient 429 / 5xx / network failures.
  - Maps every upstream failure to a typed exception with a friendly mobile message.
"""

from __future__ import annotations

import asyncio
import json
import logging
import socket
import time
import urllib.error
import urllib.request
from typing import Any, Dict, Optional

from app.core.config import Settings, get_settings

logger = logging.getLogger("pennywise.sarvam")


class SarvamError(RuntimeError):
    """Base error with safe mobile-facing message and HTTP status hint."""

    code: str = "sarvam_error"
    status_code: int = 502

    def __init__(self, user_message: str, *, technical_detail: str = "") -> None:
        super().__init__(user_message)
        self.user_message = user_message
        self.technical_detail = technical_detail


class SarvamConfigurationError(SarvamError):
    code = "sarvam_not_configured"
    status_code = 503


class SarvamAuthError(SarvamError):
    code = "sarvam_auth_error"
    status_code = 502


class SarvamRateLimitError(SarvamError):
    code = "sarvam_rate_limited"
    status_code = 429


class SarvamValidationError(SarvamError):
    code = "sarvam_validation_error"
    status_code = 400


class SarvamTimeoutError(SarvamError):
    code = "sarvam_timeout"
    status_code = 504


class SarvamUpstreamError(SarvamError):
    code = "sarvam_unavailable"
    status_code = 502


def _build_multipart_body(
    fields: Dict[str, str],
    file_field: str,
    filename: str,
    file_bytes: bytes,
    content_type: str,
) -> tuple[bytes, str]:
    boundary = "----PennyWiseSarvamBoundary7MA4YWxkTrZu0gW"
    safe_filename = (filename or "expense.webm").replace('"', "").replace("\r", "").replace("\n", "")
    parts: list[bytes] = []
    for key, value in fields.items():
        parts.append(
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="{key}"\r\n\r\n'
            f"{value}\r\n".encode("utf-8")
        )
    parts.append(
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="{file_field}"; filename="{safe_filename}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n".encode("utf-8")
        + file_bytes
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def _classify_http_error(status_code: int, endpoint: str) -> SarvamError:
    if status_code in (401, 403):
        return SarvamAuthError(
            "Sarvam AI credentials were rejected. Please check SARVAM_API_KEY on the server.",
            technical_detail=f"HTTP {status_code} on {endpoint}",
        )
    if status_code == 429:
        return SarvamRateLimitError(
            "Voice AI is busy right now. Please wait a few seconds and try again.",
            technical_detail=f"HTTP 429 on {endpoint}",
        )
    if status_code in (400, 413, 415, 422):
        return SarvamValidationError(
            "Sorry, that audio or message could not be processed. Please try again or enter it manually.",
            technical_detail=f"HTTP {status_code} on {endpoint}",
        )
    if status_code in (502, 503, 504):
        return SarvamUpstreamError(
            "Sarvam AI is temporarily unavailable. Please try again or enter your expense manually.",
            technical_detail=f"HTTP {status_code} on {endpoint}",
        )
    return SarvamUpstreamError(
        "Could not complete the AI request right now. Please try again or enter your expense manually.",
        technical_detail=f"HTTP {status_code} on {endpoint}",
    )


class SarvamClient:
    """Single reusable Sarvam REST client shared across Saaras, 105B, and Bulbul."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()

    @property
    def is_mock_active(self) -> bool:
        return bool(self.settings.sarvam_mock_mode and not self.settings.sarvam_configured)

    def require_api_key(self) -> str:
        if not self.settings.sarvam_configured:
            raise SarvamConfigurationError(
                "Sarvam AI is not configured yet. Set SARVAM_API_KEY in backend environment variables "
                "or enable SARVAM_MOCK_MODE=true for offline testing."
            )
        return self.settings.sarvam_api_key

    def post_json(self, endpoint: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        api_key = self.require_api_key()
        body = json.dumps(payload).encode("utf-8")
        headers = {
            "api-subscription-key": api_key,
            "Content-Type": "application/json",
        }
        return self._execute_with_retry(endpoint=endpoint, body=body, headers=headers)

    async def apost_json(self, endpoint: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        return await asyncio.to_thread(self.post_json, endpoint, payload)

    def post_multipart(
        self,
        endpoint: str,
        *,
        fields: Dict[str, str],
        file_field: str,
        filename: str,
        file_bytes: bytes,
        content_type: str,
    ) -> Dict[str, Any]:
        api_key = self.require_api_key()
        body, multipart_ct = _build_multipart_body(
            fields=fields,
            file_field=file_field,
            filename=filename,
            file_bytes=file_bytes,
            content_type=content_type,
        )
        headers = {
            "api-subscription-key": api_key,
            "Content-Type": multipart_ct,
        }
        return self._execute_with_retry(endpoint=endpoint, body=body, headers=headers)

    async def apost_multipart(
        self,
        endpoint: str,
        *,
        fields: Dict[str, str],
        file_field: str,
        filename: str,
        file_bytes: bytes,
        content_type: str,
    ) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self.post_multipart,
            endpoint,
            fields=fields,
            file_field=file_field,
            filename=filename,
            file_bytes=file_bytes,
            content_type=content_type,
        )

    def _execute_with_retry(
        self,
        *,
        endpoint: str,
        body: bytes,
        headers: Dict[str, str],
    ) -> Dict[str, Any]:
        url = f"{self.settings.sarvam_base_url}{endpoint}"
        attempts = max(1, self.settings.sarvam_max_retries + 1)

        for attempt in range(attempts):
            started = time.monotonic()
            try:
                req = urllib.request.Request(url, data=body, headers=headers, method="POST")
                with urllib.request.urlopen(req, timeout=self.settings.sarvam_timeout_seconds) as resp:
                    raw = resp.read().decode("utf-8")
                    elapsed_ms = int((time.monotonic() - started) * 1000)
                    logger.info("sarvam_request_ok endpoint=%s status=%s latency_ms=%d", endpoint, resp.status, elapsed_ms)
                    parsed = json.loads(raw)
                    if not isinstance(parsed, dict):
                        raise SarvamValidationError(
                            "Received an unexpected AI response format. Please try again.",
                            technical_detail=f"non-dict JSON on {endpoint}",
                        )
                    return parsed
            except urllib.error.HTTPError as exc:
                err = _classify_http_error(exc.code, endpoint)
                elapsed_ms = int((time.monotonic() - started) * 1000)
                logger.warning(
                    "sarvam_request_http_error endpoint=%s status=%s attempt=%d latency_ms=%d",
                    endpoint,
                    exc.code,
                    attempt + 1,
                    elapsed_ms,
                )
                retryable = exc.code in (429, 500, 502, 503, 504)
                if retryable and attempt < attempts - 1:
                    time.sleep(0.35 * (attempt + 1))
                    continue
                raise err from exc
            except (TimeoutError, socket.timeout) as exc:
                logger.warning("sarvam_request_timeout endpoint=%s attempt=%d", endpoint, attempt + 1)
                if attempt < attempts - 1:
                    time.sleep(0.35 * (attempt + 1))
                    continue
                raise SarvamTimeoutError(
                    "The AI assistant took too long to respond. Please try again or enter your expense manually.",
                    technical_detail=f"timeout on {endpoint}",
                ) from exc
            except urllib.error.URLError as exc:
                logger.warning("sarvam_request_network_error endpoint=%s attempt=%d", endpoint, attempt + 1)
                if isinstance(exc.reason, (TimeoutError, socket.timeout)):
                    if attempt < attempts - 1:
                        time.sleep(0.35 * (attempt + 1))
                        continue
                    raise SarvamTimeoutError(
                        "The AI assistant took too long to respond. Please try again or enter your expense manually.",
                        technical_detail=f"timeout on {endpoint}",
                    ) from exc
                if attempt < attempts - 1:
                    time.sleep(0.35 * (attempt + 1))
                    continue
                raise SarvamUpstreamError(
                    "Could not reach Sarvam AI right now. Check your internet connection or enter the expense manually.",
                    technical_detail=f"network error on {endpoint}",
                ) from exc
            except json.JSONDecodeError as exc:
                logger.warning("sarvam_invalid_json endpoint=%s", endpoint)
                raise SarvamValidationError(
                    "Received an unreadable AI response. Please try again or enter your expense manually.",
                    technical_detail=f"invalid JSON on {endpoint}",
                ) from exc

        raise SarvamUpstreamError(
            "Sarvam AI is temporarily unavailable. Please try again or enter your expense manually.",
            technical_detail=f"retries exhausted on {endpoint}",
        )
