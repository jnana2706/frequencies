from functools import lru_cache
from ..config import settings
from .base import CatalogueProvider


@lru_cache
def get_provider() -> CatalogueProvider:
    if settings.catalogue_provider == "ytmusic":
        from .ytmusic import YTMusicProvider
        return YTMusicProvider(settings.catalogue_language, settings.catalogue_location)
    raise RuntimeError(f"Unknown CATALOGUE_PROVIDER {settings.catalogue_provider}")
