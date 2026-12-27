"""Fetches satellite tiles, and keeps those we may keep on disk. Network and files only; no database.

The browser never talks to the imagery provider: it asks us, so the provider only sees the server's address and never
who is looking.
"""
from __future__ import annotations

import os
from pathlib import Path

import requests

MAX_TILE_BYTES = 2 * 1024 * 1024
USER_AGENT = "Traening/1.0 (family training app)"


class TileUnavailable(RuntimeError):
    """The provider has no tile, or could not be reached."""


def _path(cache_dir: str, provider: str, z: int, x: int, y: int) -> Path:
    return Path(cache_dir) / provider / str(z) / str(x) / f"{y}.jpg"


def read_cached(cache_dir: str, provider: str, z: int, x: int, y: int) -> bytes | None:
    path = _path(cache_dir, provider, z, x, y)
    try:
        return path.read_bytes()
    except OSError:
        return None


def fetch(url: str) -> bytes:
    try:
        response = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=15)
    except requests.RequestException as exc:
        raise TileUnavailable("Kortudbyderen kunne ikke nås") from exc
    content_type = response.headers.get("content-type", "")
    if response.status_code != 200 or not content_type.startswith("image/") or len(response.content) > MAX_TILE_BYTES:
        raise TileUnavailable(f"Kortudbyderen gav ikke dette felt (HTTP {response.status_code})")
    return response.content


def store(cache_dir: str, provider: str, z: int, x: int, y: int, data: bytes) -> None:
    path = _path(cache_dir, provider, z, x, y)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(f".{os.getpid()}.tmp")
    tmp.write_bytes(data)
    tmp.replace(path)  # atomic: a reader never sees half a tile
