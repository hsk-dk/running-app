"""Satellite tiles for the route films: pick the provider and fetch the tile. Only the Danish photos are kept on disk;
Esri's terms do not clearly allow its basemap tiles to be stored, so those are passed straight through."""
from __future__ import annotations

import logging

from app import tiles
from app.config import settings
from app.domain import tiles as tile_rules
from app.errors import NotFoundError, UpstreamError

logger = logging.getLogger(__name__)


def get_tile(z: int, x: int, y: int) -> tuple[bytes, str]:
    """(JPEG bytes, provider) for one tile. NotFoundError for coordinates that are not a tile."""
    if not tile_rules.valid_tile(z, x, y):
        raise NotFoundError("Ukendt kortfelt")
    api_key = settings.DATAFORDELER_API_KEY
    provider = tile_rules.provider_for(z, x, y, bool(api_key))
    try:
        return _load(provider, z, x, y, api_key), provider
    except tiles.TileUnavailable as exc:
        if provider == tile_rules.WORLD:
            raise UpstreamError(str(exc)) from exc
        logger.warning("Danish aerial photo %s/%s/%s failed, using the world imagery: %s", z, x, y, exc)
    # The Danish photos failed (a key that is wrong or has run out, or just outside the border): the world imagery is better than a hole.
    try:
        return _load(tile_rules.WORLD, z, x, y, api_key), tile_rules.WORLD
    except tiles.TileUnavailable as exc:
        raise UpstreamError(str(exc)) from exc


def _load(provider: str, z: int, x: int, y: int, api_key: str) -> bytes:
    if provider != tile_rules.DENMARK:
        return tiles.fetch(tile_rules.tile_url(provider, z, x, y))
    cached = tiles.read_cached(settings.TILE_CACHE_DIR, provider, z, x, y)
    if cached is not None:
        return cached
    data = tiles.fetch(tile_rules.tile_url(provider, z, x, y, api_key))
    try:
        tiles.store(settings.TILE_CACHE_DIR, provider, z, x, y, data)
    except OSError:
        pass  # a full or read-only disk only costs a refetch next time
    return data
