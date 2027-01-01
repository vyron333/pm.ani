# ANI.PM 0.1.6

## Anime details and metadata
- Centered anime title artwork above the watch player.
- Added an anime-details hero banner that plays the AniList-linked YouTube trailer when available, with artwork/title fallback when no trailer is listed.
- Added synopsis fallback order: AniList first, then exact AniList-to-Kitsu mapping, then Jikan/MyAnimeList by MAL ID.
- Added Kitsu poster/cover artwork as optional metadata fallback.
- Added a complete episode guide to the anime details page.
- When the streaming catalogue has no episode records but AniList provides a total episode count, the guide still lists the numbered episodes. These entries do not imply that a stream or episode description exists.
- Episode metadata continues to use ANI.PM first, then Kitsu/AniZip metadata where available.

## Reliability notes
- AniList remains authoritative for catalogue identity, ratings, year, genres, tags and episode totals.
- Trailer playback depends on a trailer URL actually being supplied by AniList; there is no guaranteed trailer for every title.
- Synopsis fallbacks depend on an exact Kitsu mapping or a valid MAL ID and Jikan availability.
- The dependency install was interrupted in this environment, so a full production build could not be run here.
