export interface SongTrackMeta {
  id: string;
  title: string;
  artist: string;
  isPresetSlot: boolean;
  hasAudio: boolean;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  addedAt?: string;
}

export interface YouTubeVideoItem {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl?: string;
}

export const DEFAULT_PRESET_SONGS: SongTrackMeta[] = [
  {
    id: 'hola-amigo',
    title: 'Hola Amigo',
    artist: 'Preset Track · Upload audio or play via YouTube',
    isPresetSlot: true,
    hasAudio: false,
  },
  {
    id: 'no-snitching',
    title: 'No Snitching',
    artist: 'Preset Track · Upload audio or play via YouTube',
    isPresetSlot: true,
    hasAudio: false,
  },
];

export interface SongDetectionResult {
  isSongRequest: boolean;
  requestedTrack: SongTrackMeta | null;
  isGenericPlayRequest: boolean;
  songQuery: string | null;
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const DISASTER_OR_WEATHER_BLOCKLIST =
  /\b(weather|mausam|temperature|temp|forecast|imd|alert|warning|flood|baadh|earthquake|bhukamp|fire|aag|cyclone|lightning|bijli|helpline|112|101|108|1078|1070|gomti|safety|protocol|emergency|remember|yaad\s*rakho)\b/i;

const SONG_FILLER_TOKENS = new Set([
  'bhai',
  'yaar',
  'please',
  'pls',
  'plz',
  'jarvis',
  'iconic',
  'ai',
  'ek',
  'koi',
  'acha',
  'achha',
  'naya',
  'new',
  'gana',
  'gaana',
  'geet',
  'song',
  'songs',
  'track',
  'music',
  'video',
  'audio',
  'sunao',
  'suna',
  'sunaiye',
  'sunaao',
  'bajao',
  'baja',
  'bajaiye',
  'chalao',
  'chala',
  'chalaao',
  'play',
  'sing',
  'gao',
  'karo',
  'krdo',
  'kardo',
  'do',
  'de',
  'dena',
  'dijiye',
  'youtube',
  'yt',
  'background',
  'par',
  'pe',
  'mein',
  'me',
  'khol',
  'kholke',
  'kholkar',
  'ke',
  'ki',
  'ka',
  'on',
  'in',
  'the',
  'a',
  'an',
  'for',
  'liye',
  'naam',
  'wala',
  'wali',
  'put',
  'listen',
  'sunna',
]);

export function extractSongQueryFromPrompt(rawPrompt: string): string | null {
  const trimmed = rawPrompt.trim();
  if (!trimmed) return null;

  const cleanedForDisplay = trimmed
    .replace(/["'“”‘’]/g, ' ')
    .replace(/[?!.,;:()[\]{}]+/g, ' ')
    .replace(/\b(?:on\s+youtube|youtube\s+(?:par|pe|mein|me|background\s*(?:mein|me)?)|in\s+background|background\s*(?:mein|me)?)\b/gi, ' ')
    .replace(/\b(?:khol\s*(?:ke|kar)|open\s+karke|open\s+and\s+play)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Check if user wrote explicit patterns like "play <song>" or "<song> song sunao" or "ek gana sunao <song>"
  const patterns: RegExp[] = [
    /(?:play|sing|put\s+on|chalao|chala\s+do|bajao|baja\s+do|sunao|suna\s+do)\s+(?:the\s+|a\s+|ek\s+)?(?:song|gana|gaana|track|music)?\s*(.+)$/i,
    /^(.+?)\s+(?:wala\s+)?(?:song|gana|gaana|track|music)\s*(?:sunao|suna\s*do|bajao|baja\s*do|chalao|chala\s*do|play|karo|kardo)?$/i,
    /^(.+?)\s+(?:sunao|suna\s*do|bajao|baja\s*do|chalao|chala\s*do|play\s*karo|play\s*kardo)$/i,
  ];

  for (const pattern of patterns) {
    const m = cleanedForDisplay.match(pattern);
    if (!m || !m[1]) continue;

    // Strip leading/trailing filler words while preserving meaningful words inside the title (e.g. "Shape of You", "Dil Tu Jaan Tu", "Arijit Singh ka Kesariya")
    const words = m[1].trim().split(/\s+/);
    while (words.length > 0 && SONG_FILLER_TOKENS.has(words[0].toLowerCase())) {
      words.shift();
    }
    while (words.length > 0 && SONG_FILLER_TOKENS.has(words[words.length - 1].toLowerCase())) {
      words.pop();
    }
    const candidate = words.join(' ').trim();
    if (candidate.length >= 2) {
      return candidate.slice(0, 90);
    }
  }

  return null;
}

export function detectSongRequest(
  rawPrompt: string,
  tracks: SongTrackMeta[],
): SongDetectionResult {
  const normalized = normalizeForMatch(rawPrompt);
  if (!normalized) {
    return {
      isSongRequest: false,
      requestedTrack: null,
      isGenericPlayRequest: false,
      songQuery: null,
    };
  }

  for (const track of tracks) {
    const cleanTitle = normalizeForMatch(track.title);
    if (cleanTitle && normalized.includes(cleanTitle)) {
      return {
        isSongRequest: true,
        requestedTrack: track,
        isGenericPlayRequest: false,
        songQuery: track.title,
      };
    }
  }

  const hasYoutubeMusicIntent =
    /\b(?:youtube|yt)\b/i.test(normalized) &&
    /\b(?:song|songs|gana|gaana|music|track|play|sunao|bajao|chalao|chala|suna)\b/i.test(
      normalized,
    );

  const hasExplicitSongCommand =
    /\b(?:ek|koi|acha|achha|naya|new)?\s*(?:gana|gaana|song|track|music|rap)\s*(?:sunao|suna|sunaiye|bajao|baja|chalao|chala|play|sing|karo|kardo|sunna)\b/i.test(
      rawPrompt,
    ) ||
    /\b(?:play|sing|put\s+on)\s+(?:a\s+|some\s+|any\s+)?(?:song|music|track|tune|rap)\b/i.test(
      rawPrompt,
    ) ||
    /\b(?:gana|gaana|song|music|track)\s+(?:sunao|suna\s+do|bajao|baja\s+do|chalao|chala\s+do|gao|play)\b/i.test(
      rawPrompt,
    ) ||
    /(?:एक|कोई)?\s*(?:गाना|गीत|सॉन्ग)\s*(?:सुनाओ|सुनाइए|बजाओ|चलाओ|गाओ|चला\s*दो|सुना\s*दो)/u.test(
      rawPrompt,
    ) ||
    /(?:सुनाओ|बजाओ|गाओ|चलाओ|चला\s*दो)\s*(?:एक|कोई)?\s*(?:गाना|गीत|सॉन्ग)/u.test(
      rawPrompt,
    ) ||
    /^(?:play|chalao|chala\s+do|bajao|sunao)\s+[a-z0-9\p{L}\s]{2,}$/iu.test(
      rawPrompt.trim(),
    );

  const isDisasterOrWeather = DISASTER_OR_WEATHER_BLOCKLIST.test(normalized);
  const extractedQuery = extractSongQueryFromPrompt(rawPrompt);

  if (
    !isDisasterOrWeather &&
    (hasExplicitSongCommand ||
      hasYoutubeMusicIntent ||
      (extractedQuery !== null &&
        /\b(?:gana|gaana|song|music|track|sunao|bajao|chalao|chala|play|youtube)\b/i.test(
          normalized,
        )))
  ) {
    return {
      isSongRequest: true,
      requestedTrack: null,
      isGenericPlayRequest: extractedQuery === null,
      songQuery: extractedQuery,
    };
  }

  return {
    isSongRequest: false,
    requestedTrack: null,
    isGenericPlayRequest: false,
    songQuery: null,
  };
}

export type SongPlayAction =
  | { action: 'none'; track: null }
  | { action: 'play'; track: SongTrackMeta }
  | { action: 'youtube'; query: string; track: SongTrackMeta | null }
  | { action: 'needs_youtube_auth'; query: string | null; track: SongTrackMeta | null }
  | { action: 'needs_upload'; track: SongTrackMeta }
  | { action: 'perform_original'; track: null };

export function pickSongToPlay(
  detection: SongDetectionResult,
  tracks: SongTrackMeta[],
  youtubeConnected = false,
): SongPlayAction {
  if (!detection.isSongRequest) {
    return { action: 'none', track: null };
  }

  if (detection.requestedTrack) {
    if (detection.requestedTrack.hasAudio) {
      return { action: 'play', track: detection.requestedTrack };
    }
    if (youtubeConnected) {
      return {
        action: 'youtube',
        query: detection.requestedTrack.title,
        track: detection.requestedTrack,
      };
    }
    return { action: 'needs_upload', track: detection.requestedTrack };
  }

  if (detection.songQuery) {
    if (youtubeConnected) {
      return {
        action: 'youtube',
        query: detection.songQuery,
        track: null,
      };
    }
    return {
      action: 'needs_youtube_auth',
      query: detection.songQuery,
      track: null,
    };
  }

  const firstPlayable = tracks.find((t) => t.hasAudio);
  if (firstPlayable) {
    return { action: 'play', track: firstPlayable };
  }

  if (youtubeConnected) {
    return {
      action: 'youtube',
      query: 'Hola Amigo KRSNA Seedhe Maut song',
      track: null,
    };
  }

  return { action: 'perform_original', track: null };
}

export function isValidYouTubeVideoId(videoId: unknown): videoId is string {
  return typeof videoId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(videoId.trim());
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function extractJsonObjectAfterMarker(source: string, marker: string): string | null {
  const markerIdx = source.indexOf(marker);
  if (markerIdx === -1) return null;

  const startIdx = source.indexOf('{', markerIdx + marker.length);
  if (startIdx === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIdx; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return source.slice(startIdx, i + 1);
      }
    }
  }

  return null;
}

function readYtTextField(field: unknown): string {
  if (!field || typeof field !== 'object') return '';
  const obj = field as { simpleText?: unknown; runs?: Array<{ text?: unknown }> };
  if (typeof obj.simpleText === 'string' && obj.simpleText.trim()) {
    return obj.simpleText.trim();
  }
  if (Array.isArray(obj.runs)) {
    const joined = obj.runs
      .map((r) => (typeof r?.text === 'string' ? r.text : ''))
      .join('')
      .trim();
    if (joined) return joined;
  }
  return '';
}

export function parseYouTubeSearchHtml(
  html: string,
  fallbackQuery: string,
  limit = 6,
): YouTubeVideoItem[] {
  if (!html || typeof html !== 'string') return [];

  const jsonStr =
    extractJsonObjectAfterMarker(html, 'var ytInitialData =') ??
    extractJsonObjectAfterMarker(html, 'window["ytInitialData"] =') ??
    extractJsonObjectAfterMarker(html, 'ytInitialData =');
  if (!jsonStr) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    return [];
  }

  const results: YouTubeVideoItem[] = [];
  const seen = new Set<string>();
  const stack: unknown[] = [parsed];

  while (stack.length > 0 && results.length < limit) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;

    if (Array.isArray(current)) {
      for (let i = current.length - 1; i >= 0; i--) {
        stack.push(current[i]);
      }
      continue;
    }

    const record = current as Record<string, unknown>;
    const renderer = record.videoRenderer as
      | {
          videoId?: unknown;
          title?: unknown;
          ownerText?: unknown;
          longBylineText?: unknown;
          shortBylineText?: unknown;
          thumbnail?: { thumbnails?: Array<{ url?: unknown }> };
        }
      | undefined;

    if (renderer && isValidYouTubeVideoId(renderer.videoId) && !seen.has(renderer.videoId)) {
      seen.add(renderer.videoId);
      const titleRaw = readYtTextField(renderer.title) || fallbackQuery;
      const channelRaw =
        readYtTextField(renderer.ownerText) ||
        readYtTextField(renderer.longBylineText) ||
        readYtTextField(renderer.shortBylineText) ||
        'YouTube';
      const thumbs = renderer.thumbnail?.thumbnails;
      const rawThumb =
        Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : undefined;
      const thumbnailUrl =
        typeof rawThumb === 'string' && rawThumb.startsWith('https://')
          ? rawThumb
          : `https://i.ytimg.com/vi/${renderer.videoId}/hqdefault.jpg`;

      results.push({
        videoId: renderer.videoId,
        title: decodeHtmlEntities(titleRaw),
        channelTitle: decodeHtmlEntities(channelRaw),
        thumbnailUrl,
      });
      continue;
    }

    const values = Object.values(record);
    for (let i = values.length - 1; i >= 0; i--) {
      if (values[i] && typeof values[i] === 'object') {
        stack.push(values[i]);
      }
    }
  }

  return results;
}

export function formatSongsForSystemPrompt(rawSongs: unknown, youtubeConnected = false): string {
  const lines: string[] = [];

  if (youtubeConnected) {
    lines.push('- YouTube Account: [CONNECTED_READY] (user can play any named song via YouTube background player)');
  }

  if (Array.isArray(rawSongs) && rawSongs.length > 0) {
    for (const item of rawSongs.slice(0, 15)) {
      if (!item || typeof item !== 'object') continue;
      const title =
        'title' in item && typeof (item as { title?: unknown }).title === 'string'
          ? (item as { title: string }).title.trim().slice(0, 80)
          : '';
      const hasAudio =
        'hasAudio' in item && typeof (item as { hasAudio?: unknown }).hasAudio === 'boolean'
          ? (item as { hasAudio: boolean }).hasAudio
          : false;
      if (!title) continue;
      lines.push(`- ${title}: ${hasAudio ? '[UPLOADED_READY]' : '[UPLOAD_NEEDED]'}`);
    }
  }

  if (lines.length === 0) return '';

  return [
    'USER SONG LIBRARY (in browser Music & Song Player):',
    ...lines,
  ].join('\n');
}

export function formatTrackDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function deriveSongTitleFromFilename(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  const clean = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return clean.slice(0, 80) || 'Uploaded Song';
}
