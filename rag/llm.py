"""两个代理共用的 DeepSeek 调用。"""

from __future__ import annotations

import json
from collections.abc import Iterator

import httpx

from rag.config import DEEPSEEK_API_KEY, DEEPSEEK_BASE_URL, DEEPSEEK_MODEL


class AskError(RuntimeError):
    pass


def _auth_headers() -> dict[str, str]:
    if not DEEPSEEK_API_KEY.strip():
        raise AskError("rag/.env 里的 DEEPSEEK_API_KEY 是空的。")
    return {"Authorization": f"Bearer {DEEPSEEK_API_KEY}"}


def _chat_url() -> str:
    return f"{DEEPSEEK_BASE_URL}/chat/completions"


def _request_body(
    messages: list[dict[str, str]],
    temperature: float,
    max_tokens: int | None,
    stream: bool,
) -> dict:
    body: dict = {
        "model": DEEPSEEK_MODEL,
        "messages": messages,
        "temperature": temperature,
        "stream": stream,
    }
    if max_tokens is not None:
        body["max_tokens"] = max_tokens
    return body


def complete(
    messages: list[dict[str, str]],
    timeout: float = 120,
    temperature: float = 0.3,
    max_tokens: int | None = None,
) -> str:
    body = _request_body(messages, temperature, max_tokens, stream=False)
    headers = _auth_headers()
    try:
        response = httpx.post(_chat_url(), headers=headers, json=body, timeout=timeout)
    except httpx.ConnectError:
        response = httpx.post(
            _chat_url(), headers=headers, json=body, timeout=timeout, trust_env=False
        )
    if response.status_code >= 400:
        detail = response.text[:300].replace(DEEPSEEK_API_KEY, "***")
        raise AskError(f"DeepSeek 返回 {response.status_code}：{detail}")
    payload = response.json()
    try:
        return payload["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError, AttributeError) as exc:
        raise AskError(f"DeepSeek 没有返回回答：{str(payload)[:300]}") from exc


def complete_stream(
    messages: list[dict[str, str]],
    timeout: float = 120,
    temperature: float = 0.3,
    max_tokens: int | None = None,
) -> Iterator[str]:
    body = _request_body(messages, temperature, max_tokens, stream=True)
    headers = _auth_headers()
    try:
        response = httpx.stream(
            "POST", _chat_url(), headers=headers, json=body, timeout=timeout
        )
    except httpx.ConnectError:
        response = httpx.stream(
            "POST",
            _chat_url(),
            headers=headers,
            json=body,
            timeout=timeout,
            trust_env=False,
        )
    with response as stream:
        if stream.status_code >= 400:
            detail = stream.read().decode("utf-8", errors="replace")[:300]
            detail = detail.replace(DEEPSEEK_API_KEY, "***")
            raise AskError(f"DeepSeek 返回 {stream.status_code}：{detail}")
        for line in stream.iter_lines():
            if not line:
                continue
            if line.startswith("data:"):
                line = line[5:].strip()
            if not line or line == "[DONE]":
                continue
            try:
                payload = json.loads(line)
            except json.JSONDecodeError:
                continue
            try:
                delta = payload["choices"][0].get("delta") or {}
                piece = delta.get("content") or ""
            except (KeyError, IndexError, AttributeError, TypeError):
                continue
            if piece:
                yield piece
