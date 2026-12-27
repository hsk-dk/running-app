"""HTTP layer: routers only parse requests, call a service and return its result."""
from fastapi import APIRouter

from . import activities, admin, challenges, family, garmin, me, planning, rewards, runna, smashrun, tiles

api_router = APIRouter()
for _module in (me, smashrun, runna, garmin, challenges, rewards, family, activities, planning, admin, tiles):
    api_router.include_router(_module.router)

__all__ = ["api_router"]
