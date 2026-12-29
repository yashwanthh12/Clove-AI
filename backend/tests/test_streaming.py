import asyncio
import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient
from groq import APIConnectionError, RateLimitError

import main


def make_chunk(content=None, finish_reason=None):
    return SimpleNamespace(
        choices=[
            SimpleNamespace(
                delta=SimpleNamespace(content=content),
                finish_reason=finish_reason,
            )
        ]
    )


class FakeStream:
    def __init__(self, *items):
        self.items = list(items)
        self.closed = False

    def __aiter__(self):
        return self

    async def __anext__(self):
        if not self.items:
            raise StopAsyncIteration
        item = self.items.pop(0)
        if isinstance(item, BaseException):
            raise item
        return item

    async def close(self):
        self.closed = True


class FakeCompletions:
    def __init__(self, result):
        self.result = result
        self.kwargs = None

    async def create(self, **kwargs):
        self.kwargs = kwargs
        if isinstance(self.result, BaseException):
            raise self.result
        return self.result


class FakeClient:
    def __init__(self, result):
        self.chat = SimpleNamespace(completions=FakeCompletions(result))
        self.closed = False

    async def close(self):
        self.closed = True


def parse_sse(body):
    events = []
    for block in body.decode("utf-8").strip().split("\n\n"):
        if not block:
            continue
        fields = {}
        data_lines = []
        for line in block.splitlines():
            if line.startswith("event:"):
                fields["event"] = line.removeprefix("event:").strip()
            elif line.startswith("data:"):
                data_lines.append(line.removeprefix("data:").strip())
        if "event" in fields:
            fields["data"] = json.loads("\n".join(data_lines))
            events.append(fields)
    return events


class ChatStreamEndpointTests(unittest.TestCase):
    def post_stream(self, result):
        fake_client = FakeClient(result)
        with (
            patch.dict(os.environ, {"GROQ_API_KEY": "test-key-not-used"}),
            patch("main.AsyncGroq", return_value=fake_client),
            TestClient(main.app) as client,
        ):
            response = client.post(
                "/chat/stream",
                json={"message": "Say hello", "history": [{"role": "user", "content": "Earlier context"}]},
            )
        return response, fake_client

    def test_existing_chat_endpoint_still_returns_json(self):
        completion = SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content="complete reply"))]
        )
        fake_client = FakeClient(completion)
        with (
            patch.dict(os.environ, {"GROQ_API_KEY": "test-key-not-used"}),
            patch("main.AsyncGroq", return_value=fake_client),
            TestClient(main.app) as client,
        ):
            response = client.post(
                "/chat",
                json={"message": "Say hello", "history": [{"role": "user", "content": "Earlier context"}]},
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"reply": "complete reply"})
        self.assertNotIn("stream", fake_client.chat.completions.kwargs)
        self.assertTrue(fake_client.closed)

    def test_streams_deltas_and_done_and_closes_resources(self):
        stream = FakeStream(
            make_chunk("Hello"),
            make_chunk(", world"),
            make_chunk(finish_reason="stop"),
        )

        response, client = self.post_stream(stream)

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.headers["content-type"].startswith("text/event-stream"))
        events = parse_sse(response.content)
        self.assertEqual([event["event"] for event in events], ["delta", "delta", "done"])
        self.assertEqual([event["data"]["text"] for event in events[:2]], ["Hello", ", world"])
        self.assertEqual(events[-1]["data"]["finish_reason"], "stop")
        self.assertTrue(client.chat.completions.kwargs["stream"])
        self.assertEqual(
            [message["role"] for message in client.chat.completions.kwargs["messages"]],
            ["system", "user", "user"],
        )
        self.assertTrue(stream.closed)
        self.assertTrue(client.closed)

    def test_empty_model_output_sends_error_event(self):
        stream = FakeStream(make_chunk(finish_reason="stop"))

        response, client = self.post_stream(stream)

        events = parse_sse(response.content)
        self.assertEqual([event["event"] for event in events], ["error"])
        self.assertIn("could not create a reply", events[0]["data"]["message"].lower())
        self.assertTrue(stream.closed)
        self.assertTrue(client.closed)

    def test_upstream_failure_after_first_delta_is_sanitized(self):
        stream = FakeStream(make_chunk("partial text"), RuntimeError("private upstream detail"))

        response, client = self.post_stream(stream)

        events = parse_sse(response.content)
        self.assertEqual([event["event"] for event in events], ["delta", "error"])
        self.assertEqual(events[0]["data"]["text"], "partial text")
        self.assertNotIn("private upstream detail", response.text)
        self.assertTrue(stream.closed)
        self.assertTrue(client.closed)

    def test_rate_limit_before_streaming_uses_http_error(self):
        request = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
        upstream_response = httpx.Response(429, request=request)
        error = RateLimitError(
            "private rate-limit detail",
            response=upstream_response,
            body={"secret": "do not return"},
        )

        response, client = self.post_stream(error)

        self.assertEqual(response.status_code, 503)
        self.assertNotIn("private rate-limit detail", response.text)
        self.assertNotIn("do not return", response.text)
        self.assertTrue(client.closed)

    def test_connection_failure_before_streaming_uses_http_error(self):
        request = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
        error = APIConnectionError(message="private connection detail", request=request)

        response, client = self.post_stream(error)

        self.assertEqual(response.status_code, 502)
        self.assertNotIn("private connection detail", response.text)
        self.assertTrue(client.closed)

    def test_missing_key_is_rejected_before_creating_client(self):
        with (
            patch.dict(os.environ, {}, clear=True),
            patch("main.AsyncGroq") as groq_client,
            TestClient(main.app) as client,
        ):
            response = client.post("/chat/stream", json={"message": "hello", "history": []})

        self.assertEqual(response.status_code, 503)
        groq_client.assert_not_called()


class ChatStreamCleanupTests(unittest.IsolatedAsyncioTestCase):
    async def test_cancellation_while_opening_stream_closes_client(self):
        client = FakeClient(asyncio.CancelledError())
        request = main.ChatRequest(message="hello", history=[])
        with (
            patch.dict(os.environ, {"GROQ_API_KEY": "test-key-not-used"}),
            patch("main.AsyncGroq", return_value=client),
        ):
            with self.assertRaises(asyncio.CancelledError):
                await main.chat_stream(request)

        self.assertTrue(client.closed)

    async def test_cancellation_closes_upstream_stream_and_client(self):
        stream = FakeStream(make_chunk("first"), asyncio.CancelledError())
        client = FakeClient(stream)
        events = main.stream_groq_events(stream, client)

        first_event = await anext(events)
        self.assertIn('"text":"first"', first_event)
        with self.assertRaises(asyncio.CancelledError):
            await anext(events)

        self.assertTrue(stream.closed)
        self.assertTrue(client.closed)

    async def test_long_responses_are_forwarded_in_multiple_deltas(self):
        long_reply = "answer " * 3_000
        stream = FakeStream(
            make_chunk(long_reply[:8_000]),
            make_chunk(long_reply[8_000:]),
        )
        client = FakeClient(stream)

        events = [event async for event in main.stream_groq_events(stream, client)]
        parsed = [
            json.loads(event.split("data: ", maxsplit=1)[1])
            for event in events
            if "event: delta\n" in event or "event: done\n" in event
        ]

        self.assertEqual("".join(item["text"] for item in parsed[:-1]), long_reply)
        self.assertEqual(len(parsed), 3)
        self.assertTrue(stream.closed)
        self.assertTrue(client.closed)


if __name__ == "__main__":
    unittest.main()
