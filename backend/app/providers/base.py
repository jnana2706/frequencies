"""Catalogue provider adapter contract.

Every provider returns data in the normalised shapes below so the rest of the
app never depends on a specific catalogue. To swap providers, implement
CatalogueProvider and point CATALOGUE_PROVIDER at it (see providers/__init__.py).

Track       {id, source, videoId?, title, artists:[{id,name}], album:{id,name}|None,
             duration (seconds|None), thumbnail, explicit}
Collection  {type: playlist|album|artist, id, title, subtitle, thumbnail}
Section     {title, items: [Track|Collection]}
"""
from __future__ import annotations
from abc import ABC, abstractmethod
from typing import Any


class CatalogueProvider(ABC):
    name = "base"

    @abstractmethod
    def search(self, q: str, kind: str | None, limit: int) -> dict[str, list[dict[str, Any]]]: ...
    @abstractmethod
    def suggestions(self, q: str) -> list[str]: ...
    @abstractmethod
    def home(self) -> list[dict[str, Any]]: ...
    @abstractmethod
    def charts(self, country: str) -> dict[str, Any]: ...
    @abstractmethod
    def moods(self) -> list[dict[str, Any]]: ...
    @abstractmethod
    def mood_playlists(self, params: str) -> list[dict[str, Any]]: ...
    @abstractmethod
    def new_releases(self) -> list[dict[str, Any]]: ...
    @abstractmethod
    def artist(self, artist_id: str) -> dict[str, Any]: ...
    @abstractmethod
    def album(self, album_id: str) -> dict[str, Any]: ...
    @abstractmethod
    def playlist(self, playlist_id: str, limit: int) -> dict[str, Any]: ...
    @abstractmethod
    def up_next(self, video_id: str, hint: str | None = None) -> list[dict[str, Any]]: ...
    @abstractmethod
    def lyrics(self, video_id: str) -> dict[str, Any] | None: ...
    @abstractmethod
    def status(self) -> dict[str, Any]: ...
