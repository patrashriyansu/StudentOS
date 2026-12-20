import asyncio
from types import SimpleNamespace

from backend.ai import gemini_service


class ModelNotAvailable(Exception):
    code = 404


class AsyncPager:
    def __init__(self, models):
        self.models = iter(models)

    def __aiter__(self):
        return self

    async def __anext__(self):
        try:
            return next(self.models)
        except StopIteration:
            raise StopAsyncIteration


class FakeTypes:
    @staticmethod
    def ThinkingConfig(**kwargs):
        return kwargs


class FakeModels:
    def __init__(self, listed_models):
        self.listed_models = listed_models
        self.generate_calls = []
        self.list_calls = 0

    async def list(self):
        self.list_calls += 1
        return AsyncPager(self.listed_models)

    async def generate_content(self, *, model, contents, config):
        self.generate_calls.append((model, contents, config))
        if model == "gemini-3.8-flash":
            raise ModelNotAvailable("404 model not found")
        return SimpleNamespace(text=f"generated with {model}")


class FakeClient:
    def __init__(self, listed_models):
        self.models = FakeModels(listed_models)


def test_uses_a_model_exposed_by_the_current_api_key_and_caches_it(monkeypatch):
    monkeypatch.setattr(gemini_service.settings, "GEMINI_MODEL", "gemini-3.8-flash")
    monkeypatch.setattr(gemini_service, "_active_gemini_model", None)
    client = FakeClient([
        SimpleNamespace(name="models/gemini-2.5-flash", supported_actions=["generateContent"]),
        SimpleNamespace(name="models/text-embedding-004", supported_actions=["embedContent"]),
    ])

    first = asyncio.run(gemini_service._generate_content_with_model_fallback(
        client, FakeTypes, "Explain binary search", "Be concise"
    ))
    second = asyncio.run(gemini_service._generate_content_with_model_fallback(
        client, FakeTypes, "Explain recursion", "Be concise"
    ))

    assert first.text == "generated with gemini-2.5-flash"
    assert second.text == "generated with gemini-2.5-flash"
    assert [call[0] for call in client.models.generate_calls] == [
        "gemini-3.8-flash",
        "gemini-2.5-flash",
        "gemini-2.5-flash",
    ]
    assert client.models.list_calls == 1
    assert client.models.generate_calls[1][2]["temperature"] == 0.35
    assert "thinking_config" not in client.models.generate_calls[1][2]


def test_does_not_select_a_model_without_generate_content_support():
    assert gemini_service._select_fallback_model(
        "gemini-3.8-flash",
        {"text-embedding-004"},
    ) is None


def test_retries_other_listed_models_when_cached_fallback_is_unavailable(monkeypatch):
    monkeypatch.setattr(gemini_service.settings, "GEMINI_MODEL", "gemini-3.8-flash")
    monkeypatch.setattr(gemini_service, "_active_gemini_model", ("gemini-3.8-flash", "gemini-2.5-flash"))

    class RetiringModels(FakeModels):
        async def generate_content(self, *, model, contents, config):
            self.generate_calls.append((model, contents, config))
            if model == "gemini-2.5-flash":
                raise ModelNotAvailable("404 model not found")
            return SimpleNamespace(text=f"generated with {model}")

    client = FakeClient([])
    client.models = RetiringModels([
        SimpleNamespace(name="models/gemini-2.5-flash", supported_actions=["generateContent"]),
        SimpleNamespace(name="models/gemini-2.5-flash-lite", supported_actions=["generateContent"]),
    ])
    result = asyncio.run(gemini_service._generate_content_with_model_fallback(client, FakeTypes, "Explain stacks"))
    assert result.text == "generated with gemini-2.5-flash-lite"
    assert [call[0] for call in client.models.generate_calls] == ["gemini-2.5-flash", "gemini-2.5-flash-lite"]


def test_availability_requires_a_listed_generation_model_and_caches(monkeypatch):
    monkeypatch.setattr(gemini_service.settings, "GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(gemini_service.settings, "GEMINI_MODEL", "gemini-3.8-flash")
    monkeypatch.setattr(gemini_service, "_availability_cache", None)
    calls = []

    async def discover():
        calls.append(True)
        return {"gemini-2.5-flash"}

    monkeypatch.setattr(gemini_service, "_discover_gemini_models", discover)
    first = asyncio.run(gemini_service.gemini_availability())
    second = asyncio.run(gemini_service.gemini_availability())
    assert first["configured"] and first["available"]
    assert second == first and len(calls) == 1


def test_availability_reports_empty_model_list_and_provider_errors(monkeypatch):
    monkeypatch.setattr(gemini_service.settings, "GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(gemini_service, "_availability_cache", None)

    async def empty():
        return set()

    monkeypatch.setattr(gemini_service, "_discover_gemini_models", empty)
    result = asyncio.run(gemini_service.gemini_availability())
    assert result["configured"] and not result["available"]
    assert "GEMINI_API_KEY" in result["message"]

    async def failed():
        raise RuntimeError("private provider detail")

    monkeypatch.setattr(gemini_service, "_availability_cache", None)
    monkeypatch.setattr(gemini_service, "_discover_gemini_models", failed)
    result = asyncio.run(gemini_service.gemini_availability())
    assert not result["available"] and "private provider detail" not in result["message"]


def test_model_discovery_requires_generate_content_support():
    client = FakeClient([
        SimpleNamespace(name="models/gemini-unknown", supported_actions=None),
        SimpleNamespace(name="models/gemini-embedding", supported_actions=["embedContent"]),
        SimpleNamespace(name="models/gemini-2.5-flash", supported_actions=["generate_content"]),
    ])
    assert asyncio.run(gemini_service._list_available_generate_content_models(client)) == {"gemini-2.5-flash"}
