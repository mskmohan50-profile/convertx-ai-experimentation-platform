from fastapi import APIRouter

from app.api.v1.endpoints import ai, analytics, auth, events, experiments, images, landing_pages, public, workspaces

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(workspaces.router, prefix="/workspaces", tags=["workspaces"])
api_router.include_router(landing_pages.router, prefix="/landing-pages", tags=["landing-pages"])
# Frontend uses /pages; same handlers, no duplicate business logic.
api_router.include_router(landing_pages.router, prefix="/pages", tags=["pages"], include_in_schema=False)
api_router.include_router(experiments.router, prefix="/experiments", tags=["experiments"])
api_router.include_router(events.router, prefix="/events", tags=["events"])
api_router.include_router(analytics.router, tags=["analytics"])
api_router.include_router(ai.router, prefix="/ai", tags=["ai"])
api_router.include_router(images.router, prefix="/images", tags=["images"])
api_router.include_router(public.router, prefix="/public", tags=["public"])
