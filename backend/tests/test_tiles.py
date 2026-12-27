"""Satellite tiles for the route films: provider choice, the disk cache and the endpoint."""
import pytest

from app import tiles
from app.domain import tiles as rules
from tests.auth_helpers import ADMIN


def test_a_tile_over_denmark_uses_the_danish_photos_only_with_a_key():
    # z=10 tile over Copenhagen: x=547, y=319
    assert rules.provider_for(10, 547, 319, True) == rules.DENMARK
    assert rules.provider_for(10, 547, 319, False) == rules.WORLD


def test_a_tile_outside_denmark_is_always_the_world_imagery():
    assert rules.provider_for(10, 301, 385, True) == rules.WORLD  # New York


def test_only_real_tile_coordinates_are_valid():
    assert rules.valid_tile(10, 547, 319)
    assert not rules.valid_tile(2, 0, 0)
    assert not rules.valid_tile(10, 1024, 0)
    assert not rules.valid_tile(25, 0, 0)
    assert not rules.valid_tile(10, -1, 0)


def test_urls_carry_the_tile_and_only_the_danish_one_the_key():
    assert rules.tile_url(rules.WORLD, 10, 547, 319, "secret").endswith("/tile/10/319/547")
    assert "secret" not in rules.tile_url(rules.WORLD, 10, 547, 319, "secret")
    assert "TileMatrix=10&TileRow=319&TileCol=547&apikey=secret" in rules.tile_url(rules.DENMARK, 10, 547, 319, "secret")


@pytest.fixture()
def tile_env(proxy, tmp_path, monkeypatch):
    import app.services.tile_service as tile_service

    monkeypatch.setattr(tile_service.settings, "TILE_CACHE_DIR", str(tmp_path / "tiles"))
    monkeypatch.setattr(tile_service.settings, "DATAFORDELER_API_KEY", "")
    calls = []

    def fake_fetch(url):
        calls.append(url)
        return b"\xff\xd8jpeg"

    monkeypatch.setattr(tiles, "fetch", fake_fetch)
    proxy.calls = calls
    return proxy


def test_a_danish_tile_is_fetched_once_and_then_served_from_the_cache(tile_env, monkeypatch):
    import app.services.tile_service as tile_service

    monkeypatch.setattr(tile_service.settings, "DATAFORDELER_API_KEY", "key")
    first = tile_env.get("/api/tiles/10/547/319", headers=ADMIN)
    second = tile_env.get("/api/tiles/10/547/319", headers=ADMIN)
    assert first.status_code == second.status_code == 200
    assert first.content == second.content == b"\xff\xd8jpeg"
    assert first.headers["content-type"] == "image/jpeg"
    assert first.headers["x-tile-provider"] == "dk"
    assert len(tile_env.calls) == 1


def test_world_tiles_are_never_stored(tile_env, tmp_path):
    for _ in range(2):
        assert tile_env.get("/api/tiles/10/301/385", headers=ADMIN).headers["x-tile-provider"] == "world"
    assert len(tile_env.calls) == 2
    assert not (tmp_path / "tiles").exists()


def test_a_bad_tile_is_not_found_and_an_unreachable_provider_is_a_bad_gateway(tile_env, monkeypatch):
    assert tile_env.get("/api/tiles/10/5000/319", headers=ADMIN).status_code == 404

    def down(url):
        raise tiles.TileUnavailable("nede")

    monkeypatch.setattr(tiles, "fetch", down)
    assert tile_env.get("/api/tiles/11/1094/638", headers=ADMIN).status_code == 502


def test_tiles_need_a_signed_in_person(tile_env):
    assert tile_env.get("/api/tiles/10/547/319").status_code in (401, 403)


def test_the_danish_photos_stop_at_the_border():
    def provider(lat, lng, z=15):
        import math
        n = 2**z
        y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
        return rules.provider_for(z, int((lng + 180) / 360 * n), int(y), True)

    assert provider(55.10, 14.90) == rules.DENMARK  # Bornholm
    assert provider(56.16, 10.20) == rules.DENMARK  # Aarhus
    assert provider(55.60, 13.00) == rules.WORLD  # Malmö


def test_the_world_imagery_fills_in_when_the_danish_photos_fail(tile_env, monkeypatch, caplog):
    import app.services.tile_service as tile_service

    monkeypatch.setattr(tile_service.settings, "DATAFORDELER_API_KEY", "wrong")

    def only_world(url):
        if "datafordeler" in url:
            raise tiles.TileUnavailable("afvist")
        return b"world"

    monkeypatch.setattr(tiles, "fetch", only_world)
    r = tile_env.get("/api/tiles/10/547/319", headers=ADMIN)
    assert (r.status_code, r.content, r.headers["x-tile-provider"]) == (200, b"world", "world")
    assert "afvist" in caplog.text  # the owner can see why, and the key itself is not in the log
    assert "wrong" not in caplog.text
