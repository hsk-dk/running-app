"""Which satellite imagery a map tile comes from. Pure: no network, no files.

Danish tiles come from the Danish aerial photos (much sharper than the world coverage, and free with a token the owner
makes at dataforsyningen.dk). Everything else, and Denmark too when no token is set, comes from Esri World Imagery.
"""
from __future__ import annotations

import math

MIN_ZOOM = 3
MAX_ZOOM = 19  # Esri has nothing sharper than this almost anywhere

DENMARK = "dk"
WORLD = "world"

# Boxes as (south, north, west, east). Two of them, so that Malmö and Skåne between Zealand and Bornholm are left out:
# the Danish photos stop at the border.
_DANISH_AREAS = (
    (54.55, 57.8, 8.0, 12.7),
    (54.95, 55.35, 14.6, 15.25),  # Bornholm
)


def valid_tile(z: int, x: int, y: int) -> bool:
    return MIN_ZOOM <= z <= MAX_ZOOM and 0 <= x < 2**z and 0 <= y < 2**z


def tile_centre(z: int, x: int, y: int) -> tuple[float, float]:
    """(latitude, longitude) of the middle of a web-mercator tile."""
    n = 2**z
    lon = (x + 0.5) / n * 360.0 - 180.0
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + 0.5) / n))))
    return lat, lon


def provider_for(z: int, x: int, y: int, has_danish_token: bool) -> str:
    lat, lon = tile_centre(z, x, y)
    in_denmark = any(south <= lat <= north and west <= lon <= east for south, north, west, east in _DANISH_AREAS)
    return DENMARK if in_denmark and has_danish_token else WORLD


def tile_url(provider: str, z: int, x: int, y: int, token: str = "") -> str:
    if provider == DENMARK:
        return (
            "https://api.dataforsyningen.dk/orto_foraar_webmercator?service=WMTS&request=GetTile&version=1.0.0"
            "&layer=orto_foraar_webmercator&style=default&format=image/jpeg&TileMatrixSet=DFD_GoogleMapsCompatible"
            f"&TileMatrix={z}&TileRow={y}&TileCol={x}&token={token}"
        )
    return f"https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
