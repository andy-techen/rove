// A curated "what should I sing?" catalog, read-only and shipped with the app as
// resources/catalog/catalog.sqlite. The main process queries it (src/main/catalog);
// the curation scripts in scripts/catalog write it. The renderer only sees what the
// search call returns.

export const CATALOG_LANGUAGES = ['en', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'es', 'other'] as const
export type CatalogLanguage = (typeof CATALOG_LANGUAGES)[number]

export const CATALOG_SONG_TYPES = ['solo', 'duet', 'band'] as const
export type CatalogSongType = (typeof CATALOG_SONG_TYPES)[number]

/**
 * Who sings on the original recording, from MusicBrainz artist data or set by hand.
 * It describes the recording, never who may sing the song: any song can be moved into
 * your key.
 */
export const CATALOG_VOICES = ['female', 'male', 'mixed'] as const
export type CatalogVoice = (typeof CATALOG_VOICES)[number]

export const CATALOG_GENRES = [
  'pop',
  'rock',
  'ballad',
  'r&b',
  'folk',
  'country',
  'hiphop',
  'jazz',
  'classical',
  'other'
] as const
export type CatalogGenre = (typeof CATALOG_GENRES)[number]

/** Moods and occasions to browse by. Curation keeps to this list so each has a label. */
export const CATALOG_TAGS = [
  'love',
  'heartbreak',
  'friendship',
  'youth',
  'wedding',
  'movie',
  'classic',
  'karaoke-classic',
  'mellow',
  'piano',
  'poetic',
  'storytelling'
] as const
export type CatalogTag = (typeof CATALOG_TAGS)[number]

export interface CatalogSong {
  /** Stable id, usually an ISRC; a synthetic id for the handful that don't have one. */
  id: string
  name: string
  artist: string
  /** Pinyin, simplified or traditional variants, so search finds the song however it's typed. */
  nameAlts?: string[]
  language: CatalogLanguage
  songType: CatalogSongType
  voice?: CatalogVoice
  /** The song's genre; free-form on disk but narrowed to CATALOG_GENRES so filters stay tidy. */
  genre?: CatalogGenre
  tags?: CatalogTag[]
  /** Seconds, when known; used to disambiguate lyrics lookups later. */
  durationSec?: number
  /** True when LRCLIB has synced lyrics for this song; the UI can promote them. */
  hasSyncedLyrics?: boolean
}

export interface CatalogSearchOptions {
  query: string
  /** Any of these languages (OR). Omitted or empty means "all languages". */
  languages?: CatalogLanguage[]
  /** Any of these song types (OR). */
  songTypes?: CatalogSongType[]
  /** Any of these voices (OR). */
  voices?: CatalogVoice[]
  /** Any of these genres (OR). */
  genres?: CatalogGenre[]
  /** Any of these tags (OR): a song matches when it has at least one of them. */
  tags?: CatalogTag[]
  /** Only songs LRCLIB has synced lyrics for. */
  syncedLyrics?: boolean
  limit?: number
  /** Results to skip: the ones already shown, when loading the next page. */
  offset?: number
}

export interface CatalogSearchResult {
  items: CatalogSong[]
  /** Every match, before `limit` and `offset`, so the UI knows whether more pages follow. */
  total: number
}

/** The filter values at least one song has, so Explore never offers an empty filter. */
export interface CatalogFacets {
  languages: CatalogLanguage[]
  voices: CatalogVoice[]
  genres: CatalogGenre[]
  tags: CatalogTag[]
  /** Some songs have synced lyrics, so filtering by them can match something. */
  syncedLyrics: boolean
}

export const CATALOG_CHANNELS = {
  search: 'catalog:search',
  facets: 'catalog:facets'
} as const

/** The options as they arrive over IPC: anything odd falls back to a safe default. */
export function parseSearchOptions(raw: unknown): CatalogSearchOptions {
  const r = (raw ?? {}) as Partial<CatalogSearchOptions>
  const languages = pickArray(r.languages, isLanguage)
  const songTypes = pickArray(r.songTypes, isSongType)
  const voices = pickArray(r.voices, isVoice)
  const genres = pickArray(r.genres, isGenre)
  const tags = pickArray(r.tags, isTag)
  return {
    query: typeof r.query === 'string' ? r.query : '',
    ...(languages.length && { languages }),
    ...(songTypes.length && { songTypes }),
    ...(voices.length && { voices }),
    ...(genres.length && { genres }),
    ...(tags.length && { tags }),
    ...(r.syncedLyrics === true && { syncedLyrics: true }),
    ...(typeof r.limit === 'number' && r.limit > 0 && { limit: Math.floor(r.limit) }),
    ...(typeof r.offset === 'number' && r.offset > 0 && { offset: Math.floor(r.offset) })
  }
}

/** Keep only the entries a type guard accepts; a non-array becomes []. */
function pickArray<T>(value: unknown, guard: (v: unknown) => v is T): T[] {
  return Array.isArray(value) ? value.filter(guard) : []
}

export function isLanguage(value: unknown): value is CatalogLanguage {
  return (CATALOG_LANGUAGES as readonly string[]).includes(value as string)
}

export function isSongType(value: unknown): value is CatalogSongType {
  return (CATALOG_SONG_TYPES as readonly string[]).includes(value as string)
}

export function isVoice(value: unknown): value is CatalogVoice {
  return (CATALOG_VOICES as readonly string[]).includes(value as string)
}

export function isGenre(value: unknown): value is CatalogGenre {
  return (CATALOG_GENRES as readonly string[]).includes(value as string)
}

export function isTag(value: unknown): value is CatalogTag {
  return (CATALOG_TAGS as readonly string[]).includes(value as string)
}
