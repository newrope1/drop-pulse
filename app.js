(() => {
  const STORAGE_KEY = 'droppulse_state_v1';

  const defaultState = {
    followedArtists: [],
    discographies: {}, // artistId -> { fetchedAt, releases: [] }
    mbCache: {}, // artistId -> { fetchedAt, info }
    listenLater: [],
    seenReleaseIds: [],
    preferences: {
      radarWindow: '365',
      radarType: 'all',
      followingSort: 'recent-release'
    }
  };

  let state = loadState();
  let currentView = 'radar';
  let previousView = 'radar';
  let activeArtistId = null;
  let activeArtistInfo = null;
  let discoverSearchResults = null; // null means show featured
  let discoverGenre = 'all';
  let discographyFilter = 'all';
  let discographySort = 'newest';
  let discographyQuery = '';
  let isRefreshing = false;

  // DOM Elements
  const views = {
    radar: document.getElementById('view-radar'),
    upcoming: document.getElementById('view-upcoming'),
    'listen-later': document.getElementById('view-listen-later'),
    discover: document.getElementById('view-discover'),
    following: document.getElementById('view-following'),
    artist: document.getElementById('view-artist')
  };

  const navBtns = document.querySelectorAll('.nav-btn, .mobile-nav-btn');
  const globalSearchInput = document.getElementById('global-search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  const refreshBtn = document.getElementById('refresh-releases-btn');
  const unseenBadge = document.getElementById('unseen-badge');
  const upcomingCountEl = document.getElementById('upcoming-count');
  const listenLaterCountEl = document.getElementById('listen-later-count');
  const followingCountEl = document.getElementById('following-count');

  // Upcoming & Listen Later elements
  const upcomingGrid = document.getElementById('upcoming-grid');
  const upcomingEmpty = document.getElementById('upcoming-empty');
  const listenLaterGrid = document.getElementById('listen-later-grid');
  const listenLaterEmpty = document.getElementById('listen-later-empty');
  const clearQueueBtn = document.getElementById('clear-queue-btn');
  const sidebarArtistsList = document.getElementById('sidebar-artists-list');
  const apiStatusPill = document.getElementById('api-status-pill');
  const apiStatusText = document.getElementById('api-status-text');

  // Radar elements
  const radarGrid = document.getElementById('radar-grid');
  const radarEmpty = document.getElementById('radar-empty');
  const radarStats = document.getElementById('radar-stats');
  const radarWindowSelect = document.getElementById('radar-window-select');
  const radarTypeFilters = document.getElementById('radar-type-filters');
  const markAllSeenBtn = document.getElementById('mark-all-seen-btn');

  // Discover elements
  const discoverGrid = document.getElementById('discover-grid');
  const discoverEmpty = document.getElementById('discover-empty');
  const discoverTitle = document.getElementById('discover-title');
  const discoverSubtitle = document.getElementById('discover-subtitle');
  const discoverGenreBar = document.getElementById('discover-genre-bar');

  // Following elements
  const followingGrid = document.getElementById('following-grid');
  const followingEmpty = document.getElementById('following-empty');
  const followingSortSelect = document.getElementById('following-sort-select');

  // Artist Discography elements
  const artistBackBtn = document.getElementById('artist-back-btn');
  const artistHero = document.getElementById('artist-hero');
  const discographyGrid = document.getElementById('discography-grid');
  const discographyTypeFilters = document.getElementById('discography-type-filters');
  const discographySearchInput = document.getElementById('discography-search-input');
  const discographySortSelect = document.getElementById('discography-sort-select');

  // Modal & Audio elements
  const albumModal = document.getElementById('album-modal');
  const modalCloseBtn = document.getElementById('modal-close-btn');
  const modalAlbumBody = document.getElementById('modal-album-body');
  const audioBar = document.getElementById('audio-bar');
  const audioPlayer = document.getElementById('audio-player');
  const audioCover = document.getElementById('audio-cover');
  const audioTrackTitle = document.getElementById('audio-track-title');
  const audioArtistName = document.getElementById('audio-artist-name');
  const audioCloseBtn = document.getElementById('audio-close-btn');

  // Backup elements
  const exportBtn = document.getElementById('export-btn');
  const importInput = document.getElementById('import-input');

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...defaultState,
          ...parsed,
          preferences: { ...defaultState.preferences, ...(parsed.preferences || {}) }
        };
      }
    } catch {
      // ignore corrupted storage
    }

    // First-run initialization with starter artists
    const initialFollowed = (window.SEED_DATA?.featuredArtists || [])
      .filter((a) => window.SEED_DATA.defaultFollowedIds.includes(a.id))
      .map((a) => ({
        id: a.id,
        name: a.name,
        genre: a.genre,
        coverUrl: a.releases[0]?.coverUrl || '',
        addedAt: Date.now()
      }));

    const initialDiscographies = {};
    for (const a of window.SEED_DATA?.featuredArtists || []) {
      if (window.SEED_DATA.defaultFollowedIds.includes(a.id)) {
        initialDiscographies[a.id] = {
          fetchedAt: 0, // force live refresh on startup
          releases: a.releases.map((r) => ({ ...r, artistId: a.id, artistName: a.name }))
        };
      }
    }

    return {
      ...defaultState,
      followedArtists: initialFollowed,
      discographies: initialDiscographies,
      seenReleaseIds: []
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // storage quota exceeded
    }
  }

  function showToast(message) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(name) {
    return String(name || '?')
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] || '')
      .join('')
      .toUpperCase();
  }

  function formatDate(dateStr) {
    if (!dateStr) return 'Unknown date';
    const d = new Date(dateStr + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function formatDuration(ms) {
    if (!ms) return '';
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${String(sec).padStart(2, '0')}`;
  }

  function isFollowing(artistId) {
    return state.followedArtists.some((a) => a.id === String(artistId));
  }

  async function toggleFollow(artist) {
    const id = String(artist.id);
    if (isFollowing(id)) {
      state.followedArtists = state.followedArtists.filter((a) => a.id !== id);
      saveState();
      showToast(`Unfollowed ${artist.name}`);
      renderAll();
      return;
    }

    const newEntry = {
      id,
      name: artist.name,
      genre: artist.genre || 'Music',
      coverUrl: artist.coverUrl || '',
      addedAt: Date.now()
    };
    state.followedArtists.unshift(newEntry);
    saveState();
    showToast(`Following ${artist.name}`);
    renderAll();

    // Fetch discography in background so Release Radar updates
    const data = await window.MusicAPI.fetchArtistDiscography(id, artist.name);
    if (data.releases.length > 0) {
      state.discographies[id] = { fetchedAt: Date.now(), releases: data.releases };
      const target = state.followedArtists.find((a) => a.id === id);
      if (target && !target.coverUrl && data.releases[0]?.coverUrl) {
        target.coverUrl = data.releases[0].coverUrl;
      }
      saveState();
      renderAll();
    }
  }

  function switchView(viewName) {
    if (viewName !== 'artist') {
      previousView = viewName;
    }
    currentView = viewName;

    Object.entries(views).forEach(([key, el]) => {
      el.classList.toggle('active', key === viewName);
    });

    navBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    if (viewName === 'radar') renderRadar();
    if (viewName === 'upcoming') renderUpcoming();
    if (viewName === 'listen-later') renderListenLater();
    if (viewName === 'discover') renderDiscover();
    if (viewName === 'following') renderFollowing();
  }

  function isInListenLater(releaseId) {
    return state.listenLater.some((r) => r.id === String(releaseId));
  }

  function toggleListenLater(release) {
    const id = String(release.id);
    if (isInListenLater(id)) {
      state.listenLater = state.listenLater.filter((r) => r.id !== id);
      showToast(`Removed "${release.title}" from Listen Later`);
    } else {
      state.listenLater.unshift({
        id,
        artistId: String(release.artistId || ''),
        artistName: release.artistName || 'Unknown Artist',
        title: release.title,
        type: release.type || 'album',
        releaseDate: release.releaseDate || '',
        trackCount: release.trackCount || 0,
        genre: release.genre || 'Music',
        coverUrl: release.coverUrl || '',
        externalUrl: release.externalUrl || '',
        savedAt: Date.now()
      });
      showToast(`Saved "${release.title}" to Listen Later`);
    }
    saveState();
    updateNavCounts();
    if (currentView === 'listen-later') renderListenLater();
    if (currentView === 'radar') renderRadar();
    if (currentView === 'upcoming') renderUpcoming();
    if (currentView === 'artist') {
      const releases = getMergedArtistReleases(activeArtistId);
      renderDiscographyGrid(releases);
    }
  }

  function getTodayStr() {
    return new Date().toISOString().slice(0, 10);
  }

  function getCountdownLabel(dateStr) {
    if (!dateStr) return 'Upcoming';
    const today = new Date(getTodayStr() + 'T00:00:00');
    const target = new Date(dateStr + 'T00:00:00');
    if (Number.isNaN(target.getTime())) return 'Upcoming';
    const diffDays = Math.round((target - today) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) return 'Out today';
    if (diffDays === 1) return 'Tomorrow';
    if (diffDays < 14) return `In ${diffDays} days`;
    const weeks = Math.round(diffDays / 7);
    if (weeks < 8) return `In ${weeks} weeks`;
    const months = Math.round(diffDays / 30);
    return `In ${months} mo`;
  }

  function downloadIcs(release) {
    const dt = (release.releaseDate || getTodayStr()).replace(/-/g, '');
    const title = `${release.artistName} — ${release.title} (Album Release)`;
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//DropPulse//Release Tracker//EN',
      'BEGIN:VEVENT',
      `UID:droppulse-${release.id}@droppulse.local`,
      `DTSTART;VALUE=DATE:${dt}`,
      `SUMMARY:${title.replace(/[,;]/g, ' ')}`,
      `DESCRIPTION:New ${release.type || 'album'} release by ${release.artistName}`,
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${release.artistName}-${release.title}.ics`.replace(/[^a-z0-9.-]/gi, '_');
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Calendar event downloaded for ${release.title}`);
  }

  function getMergedArtistReleases(artistId) {
    const itunes = state.discographies[artistId]?.releases || [];
    const mbUpcoming = state.mbCache[artistId]?.info?.upcomingReleases || [];
    const seen = new Set(itunes.map((r) => `${r.title.toLowerCase()}|${r.releaseDate}`));
    const merged = [...itunes];
    for (const u of mbUpcoming) {
      const key = `${u.title.toLowerCase()}|${u.releaseDate}`;
      if (!seen.has(key)) merged.push(u);
    }
    return merged;
  }

  async function enrichWithMusicBrainz(artist) {
    const id = String(artist.id);
    const cachedMb = state.mbCache[id];
    const isFresh = cachedMb && Date.now() - cachedMb.fetchedAt < 1000 * 60 * 60 * 24;
    if (isFresh) return cachedMb.info;

    const info = await window.MusicAPI.fetchMusicBrainzArtistInfo(artist.name, id);
    if (info) {
      state.mbCache[id] = { fetchedAt: Date.now(), info };
      saveState();
      updateNavCounts();
    }
    return info;
  }

  async function openArtistDiscography(artist) {
    activeArtistId = String(artist.id);
    activeArtistInfo = artist;
    discographyFilter = 'all';
    discographySort = 'newest';
    discographyQuery = '';
    discographySearchInput.value = '';
    discographySortSelect.value = 'newest';
    discographyTypeFilters.querySelectorAll('.chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.filter === 'all');
    });

    switchView('artist');
    const cachedMb = state.mbCache[activeArtistId]?.info || null;
    renderArtistHero(artist, null, cachedMb);
    discographyGrid.innerHTML = Array.from({ length: 6 }, () => '<div class="skeleton"></div>').join('');

    const cached = state.discographies[activeArtistId];
    const isFresh = cached && Date.now() - cached.fetchedAt < 1000 * 60 * 30 && cached.releases.length > 0;

    let releases;
    if (isFresh) {
      releases = getMergedArtistReleases(activeArtistId);
      renderArtistHero(artist, releases, cachedMb);
      renderDiscographyGrid(releases);
    } else {
      const data = await window.MusicAPI.fetchArtistDiscography(activeArtistId, artist.name);
      if (data.artist) {
        activeArtistInfo = { ...artist, ...data.artist };
      }
      if (data.releases.length > 0) {
        state.discographies[activeArtistId] = { fetchedAt: Date.now(), releases: data.releases };
        const followed = state.followedArtists.find((a) => a.id === activeArtistId);
        if (followed && data.releases[0]?.coverUrl) {
          followed.coverUrl = data.releases[0].coverUrl;
        }
        saveState();
      }
      releases = getMergedArtistReleases(activeArtistId);
      renderArtistHero(activeArtistInfo, releases, cachedMb);
      renderDiscographyGrid(releases);
      renderSidebarArtists();
    }

    // Background MusicBrainz enrichment
    const mbInfo = await enrichWithMusicBrainz(activeArtistInfo);
    if (mbInfo && currentView === 'artist' && activeArtistId === String(artist.id)) {
      const updatedReleases = getMergedArtistReleases(activeArtistId);
      renderArtistHero(activeArtistInfo, updatedReleases, mbInfo);
      renderDiscographyGrid(updatedReleases);
    }
  }

  function renderArtistHero(artist, releases, mbInfo = null) {
    const following = isFollowing(artist.id);
    const groupedCount = releases ? window.MusicAPI.groupDiscographyEditions(releases).length : null;
    const countText = groupedCount !== null ? `${groupedCount} release${groupedCount === 1 ? '' : 's'}` : 'Loading discography...';
    const cover = artist.coverUrl || releases?.[0]?.coverUrl || '';

    const mbParts = [];
    if (mbInfo?.type) mbParts.push(mbInfo.type);
    if (mbInfo?.country) mbParts.push(mbInfo.country);
    if (mbInfo?.activeYears) mbParts.push(mbInfo.activeYears);

    const tagsHtml = mbInfo?.tags?.length
      ? `<div class="mb-tags">${mbInfo.tags.map((t) => `<span class="mb-tag">${escapeHtml(t)}</span>`).join('')}</div>`
      : '';

    artistHero.innerHTML = `
      <div class="artist-hero-left">
        ${
          cover
            ? `<img class="artist-hero-avatar" src="${escapeHtml(cover)}" alt="${escapeHtml(artist.name)}" />`
            : `<div class="artist-hero-avatar">${escapeHtml(getInitials(artist.name))}</div>`
        }
        <div>
          <h1>${escapeHtml(artist.name)}</h1>
          <div class="artist-hero-meta">
            ${escapeHtml(artist.genre || 'Music')}${mbParts.length ? ` • ${escapeHtml(mbParts.join(' • '))}` : ''} • ${countText}
          </div>
          ${tagsHtml}
        </div>
      </div>
      <div>
        <button class="follow-btn ${following ? 'following' : ''}" id="hero-follow-btn">
          ${following ? 'Following ✓' : '+ Follow Artist'}
        </button>
      </div>
    `;

    document.getElementById('hero-follow-btn').addEventListener('click', () => {
      toggleFollow(artist);
      renderArtistHero(artist, releases, mbInfo);
    });
  }

  function renderDiscographyGrid(releases) {
    let list = window.MusicAPI.groupDiscographyEditions(releases);

    if (discographyFilter !== 'all') {
      list = list.filter((r) => r.type === discographyFilter);
    }

    if (discographyQuery.trim()) {
      const q = discographyQuery.trim().toLowerCase();
      list = list.filter((r) => r.title.toLowerCase().includes(q));
    }

    if (discographySort === 'newest') {
      list.sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''));
    } else if (discographySort === 'oldest') {
      list.sort((a, b) => (a.releaseDate || '').localeCompare(b.releaseDate || ''));
    } else if (discographySort === 'title') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }

    if (list.length === 0) {
      discographyGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-icon">💿</div>
          <h3>No matching releases</h3>
          <p>Try clearing your filter or search query.</p>
        </div>
      `;
      return;
    }

    const today = getTodayStr();
    discographyGrid.innerHTML = list
      .map((r) => createReleaseCardHtml(r, { isUpcoming: Boolean(r.releaseDate && r.releaseDate > today) }))
      .join('');
    bindReleaseCardEvents(discographyGrid, list);
  }

  function getUpcomingReleases() {
    const followedIds = new Set(state.followedArtists.map((a) => a.id));
    const today = getTodayStr();
    const map = new Map();

    for (const id of followedIds) {
      for (const r of getMergedArtistReleases(id)) {
        if (r.releaseDate && r.releaseDate > today) {
          const key = `${r.artistId}|${r.title.toLowerCase()}|${r.releaseDate}`;
          if (!map.has(key)) map.set(key, r);
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
  }

  function renderUpcoming() {
    const upcoming = getUpcomingReleases();
    upcomingCountEl.textContent = upcoming.length;

    if (upcoming.length === 0) {
      upcomingGrid.innerHTML = '';
      upcomingEmpty.classList.remove('hidden');
      return;
    }

    upcomingEmpty.classList.add('hidden');
    upcomingGrid.innerHTML = upcoming
      .map((r) => createReleaseCardHtml(r, { isUpcoming: true, showCalendarBtn: true }))
      .join('');
    bindReleaseCardEvents(upcomingGrid, upcoming);
  }

  function renderListenLater() {
    listenLaterCountEl.textContent = state.listenLater.length;

    if (state.listenLater.length === 0) {
      listenLaterGrid.innerHTML = '';
      listenLaterEmpty.classList.remove('hidden');
      return;
    }

    listenLaterEmpty.classList.add('hidden');
    const today = getTodayStr();
    listenLaterGrid.innerHTML = state.listenLater
      .map((r) => createReleaseCardHtml(r, { isUpcoming: Boolean(r.releaseDate && r.releaseDate > today) }))
      .join('');
    bindReleaseCardEvents(listenLaterGrid, state.listenLater);
  }

  function updateNavCounts() {
    followingCountEl.textContent = state.followedArtists.length;
    upcomingCountEl.textContent = getUpcomingReleases().length;
    listenLaterCountEl.textContent = state.listenLater.length;
  }

  function getRadarReleases() {
    const followedIds = new Set(state.followedArtists.map((a) => a.id));
    const today = getTodayStr();
    let all = [];

    for (const id of followedIds) {
      const disc = state.discographies[id];
      if (disc?.releases) {
        all.push(...disc.releases.filter((r) => !r.releaseDate || r.releaseDate <= today));
      }
    }

    // Deduplicate by release ID
    const seenMap = new Map();
    for (const r of all) {
      if (!seenMap.has(r.id)) seenMap.set(r.id, r);
    }
    all = Array.from(seenMap.values());

    // Time window filter
    const win = state.preferences.radarWindow;
    if (win !== 'all') {
      const days = Number(win);
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - days);
      const cutoffStr = cutoff.toISOString().slice(0, 10);
      all = all.filter((r) => r.releaseDate && r.releaseDate >= cutoffStr);
    }

    // Type filter
    const typeFilter = state.preferences.radarType;
    if (typeFilter !== 'all') {
      all = all.filter((r) => r.type === typeFilter);
    }

    all.sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''));
    return all;
  }

  function getUnseenCount(releases) {
    const seenSet = new Set(state.seenReleaseIds);
    return releases.filter((r) => !seenSet.has(r.id)).length;
  }

  function renderRadar() {
    radarWindowSelect.value = state.preferences.radarWindow;
    radarTypeFilters.querySelectorAll('.chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.filter === state.preferences.radarType);
    });

    const releases = getRadarReleases();
    const unseenCount = getUnseenCount(releases);

    if (unseenCount > 0) {
      unseenBadge.textContent = unseenCount;
      unseenBadge.classList.remove('hidden');
    } else {
      unseenBadge.classList.add('hidden');
    }

    radarStats.innerHTML = `
      <div class="stat-card">
        <div class="stat-label">Followed Artists</div>
        <div class="stat-value">${state.followedArtists.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Releases in Window</div>
        <div class="stat-value">${releases.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Unseen Drops</div>
        <div class="stat-value">${unseenCount}</div>
      </div>
    `;

    if (releases.length === 0) {
      if (isRefreshing) {
        radarEmpty.classList.add('hidden');
        radarGrid.innerHTML = Array.from({ length: 6 }, () => '<div class="skeleton"></div>').join('');
        return;
      }
      radarGrid.innerHTML = '';
      radarEmpty.classList.remove('hidden');
      return;
    }

    radarEmpty.classList.add('hidden');
    const seenSet = new Set(state.seenReleaseIds);
    radarGrid.innerHTML = releases.map((r) => createReleaseCardHtml(r, { isNew: !seenSet.has(r.id) })).join('');
    bindReleaseCardEvents(radarGrid, releases);
  }

  function createReleaseCardHtml(release, options = {}) {
    const { isNew = false, isUpcoming = false, showCalendarBtn = false } = options;
    const typeLabel = release.type === 'single' ? 'Single / EP' : 'Album';
    const saved = isInListenLater(release.id);
    const editionsCount = release.editions ? release.editions.length : 0;

    const coverHtml = release.coverUrl
      ? `<img class="release-cover" src="${escapeHtml(release.coverUrl)}" alt="${escapeHtml(release.title)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='grid';" />
         <div class="release-cover" style="display:none;place-items:center;font-weight:800;font-size:1.5rem;color:var(--text-muted);">${escapeHtml(getInitials(release.title))}</div>`
      : `<div class="release-cover" style="display:grid;place-items:center;font-weight:800;font-size:1.5rem;color:var(--text-muted);">${escapeHtml(getInitials(release.title))}</div>`;

    let rightBadge = '';
    if (isUpcoming) {
      rightBadge = `<span class="countdown-badge">${escapeHtml(getCountdownLabel(release.releaseDate))}</span>`;
    } else if (isNew) {
      rightBadge = `<span class="new-badge">NEW</span>`;
    }

    return `
      <article class="release-card" data-release-id="${escapeHtml(release.id)}">
        <div class="release-cover-wrap">
          ${coverHtml}
          <div class="badge-row">
            <span class="type-badge">${typeLabel}</span>
            ${rightBadge}
          </div>
          ${editionsCount > 1 ? `<span class="editions-badge">${editionsCount} editions</span>` : ''}
          <button class="bookmark-card-btn ${saved ? 'saved' : ''}" data-action="bookmark" title="${saved ? 'Remove from Listen Later' : 'Save to Listen Later'}" aria-label="Save to Listen Later">
            <svg viewBox="0 0 24 24" fill="${saved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
            </svg>
          </button>
        </div>
        <div class="release-body">
          <div class="release-title" title="${escapeHtml(release.title)}">${escapeHtml(release.title)}</div>
          <button class="release-artist-link" data-artist-id="${escapeHtml(release.artistId)}">${escapeHtml(release.artistName)}</button>
          <div class="release-meta">
            <span>${formatDate(release.releaseDate)}</span>
            <span>${release.trackCount ? `${release.trackCount} track${release.trackCount === 1 ? '' : 's'}` : ''}</span>
          </div>
          ${showCalendarBtn ? `<button class="ics-btn" data-action="ics">+ Add to Calendar (.ics)</button>` : ''}
        </div>
      </article>
    `;
  }

  function bindReleaseCardEvents(container, releasesList) {
    container.querySelectorAll('.release-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        const bookmarkBtn = e.target.closest('[data-action="bookmark"]');
        if (bookmarkBtn) {
          e.stopPropagation();
          const rel = releasesList.find((r) => r.id === card.dataset.releaseId);
          if (rel) toggleListenLater(rel);
          return;
        }

        const icsBtn = e.target.closest('[data-action="ics"]');
        if (icsBtn) {
          e.stopPropagation();
          const rel = releasesList.find((r) => r.id === card.dataset.releaseId);
          if (rel) downloadIcs(rel);
          return;
        }

        const artistBtn = e.target.closest('.release-artist-link');
        if (artistBtn) {
          e.stopPropagation();
          const aId = artistBtn.dataset.artistId;
          const release = releasesList.find((r) => r.artistId === aId);
          const followed = state.followedArtists.find((a) => a.id === aId);
          openArtistDiscography(
            followed || { id: aId, name: release?.artistName || 'Artist', genre: release?.genre || 'Music' }
          );
          return;
        }

        const relId = card.dataset.releaseId;
        const release = releasesList.find((r) => r.id === relId);
        if (release) openAlbumModal(release);
      });
    });
  }

  async function openAlbumModal(release, activeEdition = null) {
    const current = activeEdition || release;
    const editions = release.editions || null;

    // Mark as seen
    if (!state.seenReleaseIds.includes(current.id)) {
      state.seenReleaseIds.push(current.id);
      saveState();
      if (currentView === 'radar') renderRadar();
    }

    const saved = isInListenLater(current.id);
    const isUpcoming = Boolean(current.releaseDate && current.releaseDate > getTodayStr());

    albumModal.classList.remove('hidden');
    modalAlbumBody.innerHTML = `
      <div class="modal-album-header">
        ${
          current.coverUrl
            ? `<img class="modal-album-cover" src="${escapeHtml(current.coverUrl)}" alt="${escapeHtml(current.title)}" onerror="this.style.display='none'" />`
            : `<div class="modal-album-cover" style="background:var(--bg-elevated);display:grid;place-items:center;font-size:2rem;font-weight:800;">${escapeHtml(getInitials(current.title))}</div>`
        }
        <div class="modal-album-info">
          <span class="type-badge">${current.type === 'single' ? 'Single / EP' : 'Album'}</span>
          <h2 id="modal-album-title">${escapeHtml(current.title)}</h2>
          <div class="modal-album-meta">
            <div><strong>${escapeHtml(current.artistName)}</strong></div>
            <div>${isUpcoming ? 'Releases' : 'Released'}: ${formatDate(current.releaseDate)}</div>
            <div>Genre: ${escapeHtml(current.genre || 'Music')}${current.trackCount ? ` • ${current.trackCount} track${current.trackCount === 1 ? '' : 's'}` : ''}</div>
          </div>
          <div class="modal-links">
            <button class="secondary-btn" id="modal-bookmark-btn">${saved ? 'Saved in Queue ✓' : '+ Listen Later'}</button>
            ${isUpcoming ? `<button class="secondary-btn" id="modal-ics-btn">+ Calendar (.ics)</button>` : ''}
            ${
              current.externalUrl
                ? `<a class="external-link" href="${escapeHtml(current.externalUrl)}" target="_blank" rel="noopener noreferrer">Open Link ↗</a>`
                : ''
            }
            <a class="external-link" href="https://open.spotify.com/search/${encodeURIComponent(`${current.artistName} ${current.title}`)}" target="_blank" rel="noopener noreferrer">Spotify ↗</a>
          </div>
        </div>
      </div>
      ${
        editions && editions.length > 1
          ? `<div class="edition-switcher">
              <div class="edition-switcher-label">Editions (${editions.length})</div>
              <div class="edition-pills">
                ${editions
                  .map(
                    (ed) =>
                      `<button class="edition-pill ${ed.id === current.id ? 'active' : ''}" data-edition-id="${escapeHtml(ed.id)}">${escapeHtml(ed.title)}</button>`
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }
      <div class="tracklist-title">Tracklist</div>
      <div class="tracklist" id="modal-tracklist">
        <div style="color:var(--text-secondary);padding:12px 0;">Loading tracks...</div>
      </div>
    `;

    document.getElementById('modal-bookmark-btn').addEventListener('click', () => {
      toggleListenLater(current);
      const nowSaved = isInListenLater(current.id);
      document.getElementById('modal-bookmark-btn').textContent = nowSaved ? 'Saved in Queue ✓' : '+ Listen Later';
    });

    const modalIcsBtn = document.getElementById('modal-ics-btn');
    if (modalIcsBtn) {
      modalIcsBtn.addEventListener('click', () => downloadIcs(current));
    }

    modalAlbumBody.querySelectorAll('.edition-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        const chosen = editions.find((ed) => ed.id === pill.dataset.editionId);
        if (chosen) openAlbumModal(release, chosen);
      });
    });

    if (current.source === 'musicbrainz') {
      const tracklistEl = document.getElementById('modal-tracklist');
      if (tracklistEl) {
        tracklistEl.innerHTML = `<div style="color:var(--text-muted);padding:8px 0;">Upcoming release announced on MusicBrainz. Full tracklist will appear once published to streaming catalogs.</div>`;
      }
      return;
    }

    const { tracks, album } = await window.MusicAPI.fetchAlbumTracks(current.id);
    const tracklistEl = document.getElementById('modal-tracklist');
    if (!tracklistEl) return;

    if (tracks.length === 0) {
      tracklistEl.innerHTML = `<div style="color:var(--text-muted);padding:8px 0;">Tracklist unavailable offline or for this release.</div>`;
      return;
    }

    const cover = album?.coverUrl || current.coverUrl;
    tracklistEl.innerHTML = tracks
      .map(
        (t) => `
      <div class="track-row">
        <span class="track-num">${t.number || '•'}</span>
        <span class="track-name">${escapeHtml(t.title)}</span>
        <span class="track-duration">${formatDuration(t.durationMs)}</span>
        ${
          t.previewUrl
            ? `<button class="track-play-btn" data-preview="${escapeHtml(t.previewUrl)}" data-title="${escapeHtml(t.title)}">▶ Preview</button>`
            : `<span></span>`
        }
      </div>
    `
      )
      .join('');

    tracklistEl.querySelectorAll('.track-play-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        playPreview(btn.dataset.preview, btn.dataset.title, current.artistName, cover);
      });
    });
  }

  function playPreview(url, title, artist, cover) {
    audioCover.src = cover || '';
    audioTrackTitle.textContent = title;
    audioArtistName.textContent = artist;
    audioPlayer.src = url;
    audioBar.classList.remove('hidden');
    audioPlayer.play().catch(() => {});
  }

  function renderDiscover() {
    let list;
    if (discoverSearchResults !== null) {
      discoverTitle.textContent = `Search Results`;
      discoverSubtitle.textContent = `Found ${discoverSearchResults.length} artist${discoverSearchResults.length === 1 ? '' : 's'} matching "${globalSearchInput.value.trim()}"`;
      discoverGenreBar.classList.add('hidden');
      list = discoverSearchResults;
    } else {
      discoverTitle.textContent = 'Search & Discover';
      discoverSubtitle.textContent = 'Browse featured artists or search worldwide to follow and view discographies.';
      discoverGenreBar.classList.remove('hidden');
      const featured = window.SEED_DATA?.featuredArtists || [];
      list = discoverGenre === 'all' ? featured : featured.filter((a) => a.genre === discoverGenre);
    }

    if (list.length === 0) {
      discoverGrid.innerHTML = '';
      discoverEmpty.classList.remove('hidden');
      return;
    }

    discoverEmpty.classList.add('hidden');
    discoverGrid.innerHTML = list.map((a) => createArtistCardHtml(a)).join('');
    bindArtistCardEvents(discoverGrid, list);
  }

  function renderFollowing() {
    followingCountEl.textContent = state.followedArtists.length;

    if (state.followedArtists.length === 0) {
      followingGrid.innerHTML = '';
      followingEmpty.classList.remove('hidden');
      return;
    }

    followingEmpty.classList.add('hidden');
    const list = [...state.followedArtists];
    const sortMode = state.preferences.followingSort;

    if (sortMode === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortMode === 'added') {
      list.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
    } else {
      // recent-release
      list.sort((a, b) => {
        const relA = state.discographies[a.id]?.releases?.[0]?.releaseDate || '';
        const relB = state.discographies[b.id]?.releases?.[0]?.releaseDate || '';
        return relB.localeCompare(relA);
      });
    }

    followingGrid.innerHTML = list.map((a) => createArtistCardHtml(a)).join('');
    bindArtistCardEvents(followingGrid, list);
  }

  function createArtistCardHtml(artist) {
    const following = isFollowing(artist.id);
    const cachedDisc = state.discographies[artist.id];
    const latestRel = cachedDisc?.releases?.[0] || artist.releases?.[0];
    const cover = artist.coverUrl || latestRel?.coverUrl || '';

    return `
      <article class="artist-card" data-artist-id="${escapeHtml(artist.id)}">
        <div class="artist-card-top">
          ${
            cover
              ? `<img class="artist-avatar" src="${escapeHtml(cover)}" alt="${escapeHtml(artist.name)}" loading="lazy" />`
              : `<div class="artist-avatar">${escapeHtml(getInitials(artist.name))}</div>`
          }
          <div class="artist-info">
            <div class="artist-name" title="${escapeHtml(artist.name)}">${escapeHtml(artist.name)}</div>
            <div class="artist-genre">${escapeHtml(artist.genre || 'Music')}</div>
          </div>
        </div>
        <div class="artist-latest">
          ${
            latestRel
              ? `Latest: ${escapeHtml(latestRel.title)} (${formatDate(latestRel.releaseDate)})`
              : 'Click Discography to load releases'
          }
        </div>
        <div class="artist-card-actions">
          <button class="follow-btn ${following ? 'following' : ''}" data-action="follow">
            ${following ? 'Following ✓' : '+ Follow'}
          </button>
          <button class="discography-btn" data-action="discography">Discography</button>
        </div>
      </article>
    `;
  }

  function bindArtistCardEvents(container, artistsList) {
    container.querySelectorAll('.artist-card').forEach((card) => {
      const id = card.dataset.artistId;
      const artist = artistsList.find((a) => String(a.id) === id);
      if (!artist) return;

      card.querySelector('.artist-card-top').addEventListener('click', () => openArtistDiscography(artist));
      card.querySelector('[data-action="discography"]').addEventListener('click', () => openArtistDiscography(artist));
      card.querySelector('[data-action="follow"]').addEventListener('click', () => toggleFollow(artist));
    });
  }

  function renderSidebarArtists() {
    followingCountEl.textContent = state.followedArtists.length;
    if (state.followedArtists.length === 0) {
      sidebarArtistsList.innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted);padding:4px 8px;">No artists followed yet</div>`;
      return;
    }

    sidebarArtistsList.innerHTML = state.followedArtists
      .map((a) => {
        const cover = a.coverUrl || state.discographies[a.id]?.releases?.[0]?.coverUrl || '';
        return `
          <button class="sidebar-artist-item" data-artist-id="${escapeHtml(a.id)}">
            ${
              cover
                ? `<img class="sidebar-artist-avatar" src="${escapeHtml(cover)}" alt="" />`
                : `<span class="sidebar-artist-avatar">${escapeHtml(getInitials(a.name))}</span>`
            }
            <span class="sidebar-artist-name">${escapeHtml(a.name)}</span>
          </button>
        `;
      })
      .join('');

    sidebarArtistsList.querySelectorAll('.sidebar-artist-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const artist = state.followedArtists.find((a) => a.id === btn.dataset.artistId);
        if (artist) openArtistDiscography(artist);
      });
    });
  }

  async function refreshFollowedReleases(silent = false) {
    if (isRefreshing || state.followedArtists.length === 0) return;
    isRefreshing = true;
    refreshBtn.classList.add('loading');
    refreshBtn.disabled = true;

    let newDropsFound = 0;
    const seenSet = new Set(state.seenReleaseIds);

    // Process in small batches of 3
    const queue = [...state.followedArtists];
    async function worker() {
      while (queue.length > 0) {
        const artist = queue.shift();
        const data = await window.MusicAPI.fetchArtistDiscography(artist.id, artist.name);
        if (data.releases.length > 0) {
          const prevIds = new Set((state.discographies[artist.id]?.releases || []).map((r) => r.id));
          for (const rel of data.releases) {
            if (!prevIds.has(rel.id) && !seenSet.has(rel.id)) {
              newDropsFound++;
            }
          }
          state.discographies[artist.id] = { fetchedAt: Date.now(), releases: data.releases };
          if (data.releases[0]?.coverUrl) {
            artist.coverUrl = data.releases[0].coverUrl;
          }
        }
      }
    }

    await Promise.all([worker(), worker(), worker()]);
    saveState();

    isRefreshing = false;
    refreshBtn.classList.remove('loading');
    refreshBtn.disabled = false;

    renderAll();
    if (!silent) {
      showToast(
        newDropsFound > 0
          ? `Found ${newDropsFound} new release${newDropsFound > 1 ? 's' : ''}!`
          : 'All followed artists are up to date.'
      );
    }
  }

  function renderAll() {
    updateNavCounts();
    renderSidebarArtists();
    if (currentView === 'radar') renderRadar();
    if (currentView === 'upcoming') renderUpcoming();
    if (currentView === 'listen-later') renderListenLater();
    if (currentView === 'discover') renderDiscover();
    if (currentView === 'following') renderFollowing();
  }

  // Event Listeners
  navBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.getElementById('empty-go-discover').addEventListener('click', () => switchView('discover'));
  document.getElementById('following-go-discover').addEventListener('click', () => switchView('discover'));
  document.getElementById('queue-go-radar').addEventListener('click', () => switchView('radar'));

  clearQueueBtn.addEventListener('click', () => {
    if (state.listenLater.length === 0) return;
    state.listenLater = [];
    saveState();
    updateNavCounts();
    renderListenLater();
    showToast('Cleared Listen Later queue');
  });

  // Search debouncing
  let searchTimer = null;
  globalSearchInput.addEventListener('input', () => {
    const val = globalSearchInput.value.trim();
    clearSearchBtn.classList.toggle('hidden', !val);

    clearTimeout(searchTimer);
    if (!val) {
      discoverSearchResults = null;
      if (currentView === 'discover') renderDiscover();
      return;
    }

    if (currentView !== 'discover') {
      switchView('discover');
    }

    discoverGrid.innerHTML = Array.from({ length: 4 }, () => '<div class="skeleton"></div>').join('');
    searchTimer = setTimeout(async () => {
      discoverSearchResults = await window.MusicAPI.searchArtists(val);
      renderDiscover();
    }, 350);
  });

  clearSearchBtn.addEventListener('click', () => {
    globalSearchInput.value = '';
    clearSearchBtn.classList.add('hidden');
    discoverSearchResults = null;
    renderDiscover();
  });

  // Radar Controls
  radarWindowSelect.addEventListener('change', () => {
    state.preferences.radarWindow = radarWindowSelect.value;
    saveState();
    renderRadar();
  });

  radarTypeFilters.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.preferences.radarType = chip.dataset.filter;
      saveState();
      renderRadar();
    });
  });

  markAllSeenBtn.addEventListener('click', () => {
    const releases = getRadarReleases();
    const set = new Set(state.seenReleaseIds);
    releases.forEach((r) => set.add(r.id));
    state.seenReleaseIds = Array.from(set);
    saveState();
    renderRadar();
    showToast('Marked all releases as seen');
  });

  // Discover Genre Chips
  discoverGenreBar.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      discoverGenre = chip.dataset.genre;
      discoverGenreBar.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      renderDiscover();
    });
  });

  // Following Sort
  followingSortSelect.value = state.preferences.followingSort;
  followingSortSelect.addEventListener('change', () => {
    state.preferences.followingSort = followingSortSelect.value;
    saveState();
    renderFollowing();
  });

  // Discography Controls
  artistBackBtn.addEventListener('click', () => switchView(previousView));

  discographyTypeFilters.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      discographyFilter = chip.dataset.filter;
      discographyTypeFilters.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      renderDiscographyGrid(getMergedArtistReleases(activeArtistId));
    });
  });

  discographySearchInput.addEventListener('input', () => {
    discographyQuery = discographySearchInput.value;
    renderDiscographyGrid(getMergedArtistReleases(activeArtistId));
  });

  discographySortSelect.addEventListener('change', () => {
    discographySort = discographySortSelect.value;
    renderDiscographyGrid(getMergedArtistReleases(activeArtistId));
  });

  // Refresh button
  refreshBtn.addEventListener('click', () => refreshFollowedReleases(false));

  // Modal close
  modalCloseBtn.addEventListener('click', () => albumModal.classList.add('hidden'));
  albumModal.addEventListener('click', (e) => {
    if (e.target === albumModal) albumModal.classList.add('hidden');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') albumModal.classList.add('hidden');
  });

  // Audio bar close
  audioCloseBtn.addEventListener('click', () => {
    audioPlayer.pause();
    audioBar.classList.add('hidden');
  });

  // Export / Import
  exportBtn.addEventListener('click', () => {
    const payload = JSON.stringify(
      { followedArtists: state.followedArtists, listenLater: state.listenLater, exportedAt: new Date().toISOString() },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'droppulse-followed-artists.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported followed artists');
  });

  importInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed.followedArtists)) {
        const existingIds = new Set(state.followedArtists.map((a) => a.id));
        let added = 0;
        for (const artist of parsed.followedArtists) {
          if (artist.id && artist.name && !existingIds.has(String(artist.id))) {
            state.followedArtists.push({ ...artist, id: String(artist.id) });
            added++;
          }
        }
        saveState();
        renderAll();
        showToast(`Imported ${added} artist${added === 1 ? '' : 's'}`);
        refreshFollowedReleases(true);
      }
    } catch {
      showToast('Invalid JSON backup file');
    }
    importInput.value = '';
  });

  // API Status Listener
  window.MusicAPI.onStatusChange((online) => {
    apiStatusPill.classList.toggle('offline', !online);
    apiStatusText.textContent = online ? 'Live Catalog' : 'Offline Fallback';
  });

  // Initial Render & Background Refresh
  refreshFollowedReleases(true);
  renderAll();
})();
