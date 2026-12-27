from fastapi import APIRouter, Depends, Response

from app.api.deps import current_user
from app.services import tile_service
from app.services.user_service import CurrentUser

router = APIRouter(prefix="/api", tags=["tiles"])


@router.get("/tiles/{z}/{x}/{y}")
def tile(z: int, x: int, y: int, _: CurrentUser = Depends(current_user)):
    """One satellite tile. The provider is named in X-Tile-Provider so the film can credit it."""
    data, provider = tile_service.get_tile(z, x, y)
    return Response(
        content=data,
        media_type="image/jpeg",
        headers={"X-Tile-Provider": provider, "Cache-Control": "private, max-age=3600"},
    )
