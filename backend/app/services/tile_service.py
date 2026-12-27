"""Satellite tiles for the route films: pick the provider and fetch the tile. Only the Danish photos are kept on disk;
Esri's terms do not clearly allow its basemap tiles to be stored, so those are passed straight through."""
from __future__ import annotations

from app import tiles
from app.config import settings
from app.domain import tiles as tile_rules
from app.errors import NotFoundError, UpstreamError


def get_tile(z: int, x: int, y: int) -> tuple[bytes, str]:
    """(JPEG bytes, provider) for one tile. NotFoundError for coordinates that are not a tile."""
    if not tile_rules.valid_tile(z, x, y):
        raise NotFoundError("Ukendt kortfelt")
    token = settings.DATAFORSYNINGEN_TOKEN
    provider = tile_rules.provider_for(z, x, y, bool(token))
    try:
        return _load(provider, z, x, y, token), provider
    except tiles.TileUnavailable as exc:
        if provider == tile_rules.WORLD:
            raise UpstreamError(str(exc)) from exc
    # The Danish photos failed (a wrong token, or just outside the border): the world imagery is better than a hole.
    try:
        return _load(tile_rules.WORLD, z, x, y, token), tile_rules.WORLD
    except tiles.TileUnavailable as exc:
        raise UpstreamError(str(exc)) from exc


def _load(provider: str, z: int, x: int, y: int, token: str) -> bytes:
    if provider != tile_rules.DENMARK:
        return tiles.fetch(tile_rules.tile_url(provider, z, x, y))
    cached = tiles.read_cached(settings.TILE_CACHE_DIR, provider, z, x, y)
    if cached is not None:
        return cached
    data = tiles.fetch(tile_rules.tile_url(provider, z, x, y, token))
    try:
        tiles.store(settings.TILE_CACHE_DIR, provider, z, x, y, data)
    except OSError:
        pass  # a full or read-only disk only costs a refetch next time
    return data
