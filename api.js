// Music Catalog API Layer (iTunes Search & Lookup API with offline fallback)
window.MusicAPI = (() => {
  const ITUNES_BASE = 'https://itunes.apple.com';
  let isOnline = true;
  const statusListeners = new Set();

  function setOnlineStatus(online) {
    if (isOnline !== online) {
      isOnline = online;
      statusListeners.forEach((cb) => cb(isOnline));
    }
  }

  function onStatusChange(cb) {
    statusListeners.add(cb);
    return () => statusListeners.delete(cb);
  }

  function upgradeArtworkUrl(url, size = 600) {
    if (!url) return '';
    return url.replace(/\/\d+x\d+bb\./, `/${size}x${size}bb.`);
  }

  function classifyReleaseType(item) {
    const name = (item.collectionName || '').toLowerCase();
    const trackCount = Number(item.trackCount || 0);
    if (name.includes(' - single') || trackCount <= 3) return 'single';
    if (name.includes(' - ep') || (trackCount >= 4 && trackCount <= 6)) return 'single';
    return 'album';
  }

  function normalizeRelease(item) {
    const releaseDate = item.releaseDate ? item.releaseDate.slice(0, 10) : '';
    return {
      id: String(item.collectionId),
      artistId: String(item.artistId),
      artistName: item.artistName || 'Unknown Artist',
      title: item.collectionName || 'Untitled Release',
      type: classifyReleaseType(item),
      releaseDate,
      trackCount: item.trackCount || 0,
      genre: item.primaryGenreName || 'Music',
      coverUrl: upgradeArtworkUrl(item.artworkUrl100, 600),
      copyright: item.copyright || '',
      externalUrl: item.collectionViewUrl || ''
    };
  }

  async function fetchJson(url, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setOnlineStatus(true);
      return data;
    } catch (err) {
      setOnlineStatus(false);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function searchArtists(query) {
    const trimmed = query.trim();
    if (!trimmed) return [];

    try {
      const url = `${ITUNES_BASE}/search?term=${encodeURIComponent(trimmed)}&entity=musicArtist&limit=20`;
      const data = await fetchJson(url);
      const seen = new Set();
      const results = [];

      for (const item of data.results || []) {
        const id = String(item.artistId);
        if (seen.has(id)) continue;
        seen.add(id);
        results.push({
          id,
          name: item.artistName,
          genre: item.primaryGenreName || 'Music',
          externalUrl: item.artistLinkUrl || '',
          coverUrl: ''
        });
      }
      return results;
    } catch {
      // Fallback to local seed search
      const q = trimmed.toLowerCase();
      return (window.SEED_DATA?.featuredArtists || []).filter(
        (a) => a.name.toLowerCase().includes(q) || a.genre.toLowerCase().includes(q)
      );
    }
  }

  async function fetchArtistDiscography(artistId, artistNameFallback = '') {
    try {
      const url = `${ITUNES_BASE}/lookup?id=${encodeURIComponent(artistId)}&entity=album&limit=100`;
      const data = await fetchJson(url);
      const results = data.results || [];
      const artistRecord = results.find((r) => r.wrapperType === 'artist');
      const rawAlbums = results
        .filter((r) => r.wrapperType === 'collection' && r.collectionType === 'Album')
        .map((item) => ({
          ...normalizeRelease(item),
          isExplicit: item.collectionExplicitness === 'explicit'
        }));

      // Deduplicate clean/explicit pairs sharing title, releaseDate, and trackCount
      const dedupedMap = new Map();
      for (const rel of rawAlbums) {
        const key = `${rel.title.toLowerCase()}|${rel.releaseDate}|${rel.trackCount}`;
        const existing = dedupedMap.get(key);
        if (!existing || (!existing.isExplicit && rel.isExplicit)) {
          dedupedMap.set(key, rel);
        }
      }

      const albums = Array.from(dedupedMap.values())
        .map(({ isExplicit, ...rest }) => rest)
        .sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''));

      return {
        artist: artistRecord
          ? {
              id: String(artistRecord.artistId),
              name: artistRecord.artistName,
              genre: artistRecord.primaryGenreName || 'Music',
              externalUrl: artistRecord.artistLinkUrl || '',
              coverUrl: albums[0]?.coverUrl || ''
            }
          : null,
        releases: albums
      };
    } catch {
      // Fallback to seed data if available
      const seed = (window.SEED_DATA?.featuredArtists || []).find(
        (a) => a.id === String(artistId) || (artistNameFallback && a.name.toLowerCase() === artistNameFallback.toLowerCase())
      );
      if (seed) {
        return {
          artist: { id: seed.id, name: seed.name, genre: seed.genre, coverUrl: seed.releases[0]?.coverUrl || '' },
          releases: seed.releases.map((r) => ({ ...r, artistId: seed.id, artistName: seed.name }))
        };
      }
      return { artist: null, releases: [] };
    }
  }

  async function fetchAlbumTracks(collectionId) {
    try {
      const url = `${ITUNES_BASE}/lookup?id=${encodeURIComponent(collectionId)}&entity=song`;
      const data = await fetchJson(url);
      const results = data.results || [];
      const albumInfo = results.find((r) => r.wrapperType === 'collection');
      const tracks = results
        .filter((r) => r.wrapperType === 'track')
        .map((t) => ({
          id: String(t.trackId),
          number: t.trackNumber,
          discNumber: t.discNumber || 1,
          title: t.trackName,
          durationMs: t.trackTimeMillis || 0,
          previewUrl: t.previewUrl || '',
          explicit: t.trackExplicitness === 'explicit'
        }));

      return {
        album: albumInfo ? normalizeRelease(albumInfo) : null,
        tracks
      };
    } catch {
      return { album: null, tracks: [] };
    }
  }

  function stripEditionSuffix(title) {
    return String(title || '')
      .replace(/\s*[\(\[][^\)\]]*(deluxe|expanded|anniversary|remaster|bonus|special|collector|platinum|super|explicit|clean|edition|version|live|instrumental|acoustic)[^\)\]]*[\)\]]/gi, '')
      .replace(/\s*-\s*(single|ep)$/i, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .toLowerCase();
  }

  function groupDiscographyEditions(releases) {
    const groups = new Map();

    for (const rel of releases) {
      const base = stripEditionSuffix(rel.title) || rel.title.toLowerCase();
      const key = `${rel.artistId || ''}|${base}|${rel.type}`;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key).push(rel);
    }

    const grouped = [];
    for (const editions of groups.values()) {
      // Sort editions so standard/shorter-named or newest appears first
      editions.sort((a, b) => {
        const aDeluxe = /(deluxe|expanded|anniversary|bonus|remaster|instrumental)/i.test(a.title) ? 1 : 0;
        const bDeluxe = /(deluxe|expanded|anniversary|bonus|remaster|instrumental)/i.test(b.title) ? 1 : 0;
        if (aDeluxe !== bDeluxe) return aDeluxe - bDeluxe;
        return (b.releaseDate || '').localeCompare(a.releaseDate || '');
      });

      const primary = { ...editions[0] };
      if (editions.length > 1) {
        primary.editions = editions;
      }
      grouped.push(primary);
    }

    grouped.sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''));
    return grouped;
  }

  async function fetchMusicBrainzArtistInfo(artistName, itunesArtistId = '') {
    if (!artistName) return null;
    try {
      const query = `artist:"${artistName.replace(/"/g, '')}"`;
      const url = `https://musicbrainz.org/ws/2/artist?query=${encodeURIComponent(query)}&fmt=json&limit=3`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      const match = (data.artists || [])[0];
      if (!match) return null;

      const lifeSpan = match['life-span'] || {};
      const begin = lifeSpan.begin ? lifeSpan.begin.slice(0, 4) : '';
      const end = lifeSpan.ended ? (lifeSpan.end ? lifeSpan.end.slice(0, 4) : '') : (begin ? 'present' : '');
      const activeYears = begin ? `${begin} – ${end}` : '';

      const tags = (match.tags || [])
        .sort((a, b) => (b.count || 0) - (a.count || 0))
        .slice(0, 5)
        .map((t) => t.name);

      // Fetch release-groups to check for upcoming announced releases
      let upcomingReleases = [];
      try {
        const rgUrl = `https://musicbrainz.org/ws/2/release-group?artist=${encodeURIComponent(match.id)}&fmt=json&limit=25`;
        const rgRes = await fetch(rgUrl);
        if (rgRes.ok) {
          const rgData = await rgRes.json();
          const today = new Date().toISOString().slice(0, 10);
          upcomingReleases = (rgData['release-groups'] || [])
            .filter((rg) => rg['first-release-date'] && rg['first-release-date'] > today)
            .map((rg) => ({
              id: `mb-${rg.id}`,
              artistId: String(itunesArtistId || match.id),
              artistName,
              title: rg.title,
              type: (rg['primary-type'] || '').toLowerCase() === 'single' || (rg['primary-type'] || '').toLowerCase() === 'ep' ? 'single' : 'album',
              releaseDate: rg['first-release-date'],
              trackCount: 0,
              genre: tags[0] || 'Music',
              coverUrl: `https://coverartarchive.org/release-group/${rg.id}/front-500`,
              externalUrl: `https://musicbrainz.org/release-group/${rg.id}`,
              source: 'musicbrainz'
            }));
        }
      } catch {
        // ignore release-group lookup errors
      }

      return {
        mbid: match.id,
        type: match.type || '',
        country: match.area?.name || match.country || '',
        disambiguation: match.disambiguation || '',
        activeYears,
        tags,
        upcomingReleases
      };
    } catch {
      return null;
    }
  }

  async function fetchGlobalCharts(country = 'us', chartType = 'topalbums') {
    try {
      const url = `${ITUNES_BASE}/${encodeURIComponent(country)}/rss/${encodeURIComponent(chartType)}/limit=25/json`;
      const data = await fetchJson(url);
      const entries = data?.feed?.entry || [];

      return entries.map((entry, idx) => {
        const images = entry['im:image'] || [];
        const bestImg = images[images.length - 1]?.label || '';
        const artistHref = entry['im:artist']?.attributes?.href || '';
        const artistIdMatch = artistHref.match(/\/id(\d+)/);
        const linkAttr = Array.isArray(entry.link) ? entry.link[0]?.attributes : entry.link?.attributes;

        return {
          rank: idx + 1,
          id: String(entry.id?.attributes?.['im:id'] || `chart-${idx}`),
          title: entry['im:name']?.label || 'Untitled',
          artistName: entry['im:artist']?.label || 'Unknown Artist',
          artistId: artistIdMatch ? artistIdMatch[1] : '',
          coverUrl: upgradeArtworkUrl(bestImg, 300),
          genre: entry.category?.attributes?.label || 'Music',
          releaseDate: entry['im:releaseDate']?.label?.slice(0, 10) || '',
          externalUrl: linkAttr?.href || '',
          type: chartType === 'topsongs' ? 'single' : 'album'
        };
      });
    } catch {
      return [];
    }
  }

  async function fetchRecommendations(followedArtists, mbCache = {}) {
    if (!followedArtists || followedArtists.length === 0) return [];
    const followedIds = new Set(followedArtists.map((a) => String(a.id)));
    const followedNames = new Set(followedArtists.map((a) => a.name.toLowerCase()));

    // Build seed terms round-robin across followed artists for diverse recommendations
    const termSources = [];
    for (const artist of followedArtists) {
      if (artist.genre && artist.genre !== 'Music') {
        termSources.push({ term: artist.genre, sourceArtist: artist.name });
      }
    }
    for (const artist of followedArtists) {
      const tags = mbCache[artist.id]?.info?.tags || [];
      if (tags[0]) {
        termSources.push({ term: tags[0], sourceArtist: artist.name });
      }
    }

    // Deduplicate terms and pick up to 4 diverse terms
    const uniqueTerms = [];
    const seenTerms = new Set();
    for (const item of termSources) {
      const key = item.term.toLowerCase();
      if (!seenTerms.has(key)) {
        seenTerms.add(key);
        uniqueTerms.push(item);
      }
    }
    const queryTerms = uniqueTerms.slice(0, 4);

    const recMap = new Map();

    // First include matching featured artists as reliable baseline
    for (const feat of window.SEED_DATA?.featuredArtists || []) {
      if (followedIds.has(feat.id) || followedNames.has(feat.name.toLowerCase())) continue;
      const match = queryTerms.find(
        (q) => feat.genre.toLowerCase().includes(q.term.toLowerCase()) || q.term.toLowerCase().includes(feat.genre.toLowerCase())
      );
      if (match) {
        recMap.set(feat.id, {
          id: feat.id,
          name: feat.name,
          genre: feat.genre,
          coverUrl: feat.releases?.[0]?.coverUrl || '',
          reason: `Similar to ${match.sourceArtist} • ${feat.genre}`
        });
      }
    }

    // Query iTunes for performing album artists in those genres/tags (avoids non-performing songwriters/producers)
    await Promise.all(
      queryTerms.map(async ({ term, sourceArtist }) => {
        try {
          const url = `${ITUNES_BASE}/search?term=${encodeURIComponent(term)}&entity=album&limit=20`;
          const data = await fetchJson(url);
          const niceTerm = term.replace(/\b\w/g, (c) => c.toUpperCase());
          for (const item of data.results || []) {
            const id = String(item.artistId || '');
            const name = (item.artistName || '').trim();
            if (!id || !name) continue;
            if (/various artists|soundtrack|cast|karaoke|lullaby/i.test(name)) continue;
            if (followedIds.has(id) || followedNames.has(name.toLowerCase())) continue;
            if (!recMap.has(id)) {
              recMap.set(id, {
                id,
                name,
                genre: item.primaryGenreName || niceTerm,
                coverUrl: upgradeArtworkUrl(item.artworkUrl100, 300),
                reason: `Because you follow ${sourceArtist} • ${niceTerm}`
              });
            }
          }
        } catch {
          // ignore individual search failure
        }
      })
    );

    return Array.from(recMap.values()).slice(0, 18);
  }

  async function fetchBillboardHot100() {
    try {
      const url = 'https://raw.githubusercontent.com/mhollingshead/billboard-hot-100/main/recent.json';
      const data = await fetchJson(url);
      const entries = (data?.data || []).slice(0, 50);
      return {
        date: data?.date || '',
        entries: entries.map((item) => ({
          rank: item.this_week,
          id: `bb-${item.this_week}-${(item.song || '').slice(0, 20)}`,
          title: item.song || 'Untitled',
          artistName: item.artist || 'Unknown Artist',
          artistId: '',
          coverUrl: '',
          lastWeek: item.last_week,
          peak: item.peak_position,
          weeksOnChart: item.weeks_on_chart,
          type: 'billboard'
        }))
      };
    } catch {
      return { date: '', entries: [] };
    }
  }

  return {
    searchArtists,
    fetchArtistDiscography,
    fetchAlbumTracks,
    groupDiscographyEditions,
    fetchMusicBrainzArtistInfo,
    fetchGlobalCharts,
    fetchBillboardHot100,
    fetchRecommendations,
    onStatusChange,
    getOnlineStatus: () => isOnline
  };
})();
