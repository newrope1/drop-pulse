(() => {
  const STORAGE_KEY = 'droppulse_state_v1';

  const defaultState = {
    followedArtists: [],
    discographies: {}, // artistId -> { fetchedAt, releases: [] }
    mbCache: {}, // artistId -> { fetchedAt, info }
    listenLater: [],
    seenReleaseIds: [],
    listenedReleaseIds: [],
    listenedLibrary: {}, // releaseId -> release metadata
    favoriteReleaseIds: [],
    albumReviews: {}, // releaseId -> { rating, note, updatedAt }
    onboardingCompleted: false,
    preferences: {
      radarWindow: '365',
      radarType: 'all',
      radarTag: 'all',
      followingSort: 'recent-release',
      librarySort: 'rating-desc',
      chartCountry: 'us',
      chartType: 'billboard-hot-100',
      autoMarkListenedOnRate: true,
      theme: 'violet',
      colorMode: 'dark',
      releaseLayout: 'grid'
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
    setup: document.getElementById('view-setup'),
    radar: document.getElementById('view-radar'),
    upcoming: document.getElementById('view-upcoming'),
    'listen-later': document.getElementById('view-listen-later'),
    library: document.getElementById('view-library'),
    charts: document.getElementById('view-charts'),
    recommendations: document.getElementById('view-recommendations'),
    discover: document.getElementById('view-discover'),
    following: document.getElementById('view-following'),
    artist: document.getElementById('view-artist')
  };

  // Setup elements
  const setupGrid = document.getElementById('setup-grid');
  const setupSearchInput = document.getElementById('setup-search-input');
  const setupSelectedCount = document.getElementById('setup-selected-count');
  const setupSkipBtn = document.getElementById('setup-skip-btn');
  const setupFinishBtn = document.getElementById('setup-finish-btn');
  const setupSelectedMap = new Map();
  let setupSearchResults = null;

  // Charts & Recommendations elements
  const chartsList = document.getElementById('charts-list');
  const chartsEmpty = document.getElementById('charts-empty');
  const chartsCountrySelect = document.getElementById('charts-country-select');
  const chartsTypeFilters = document.getElementById('charts-type-filters');
  const recommendationsGrid = document.getElementById('recommendations-grid');
  const recommendationsEmpty = document.getElementById('recommendations-empty');
  const refreshRecsBtn = document.getElementById('refresh-recs-btn');
  let cachedRecommendations = null;

  const navBtns = document.querySelectorAll('.nav-btn, .mobile-nav-btn');
  const globalSearchInput = document.getElementById('global-search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  const refreshBtn = document.getElementById('refresh-releases-btn');
  const unseenBadge = document.getElementById('unseen-badge');
  const upcomingCountEl = document.getElementById('upcoming-count');
  const listenLaterCountEl = document.getElementById('listen-later-count');
  const libraryCountEl = document.getElementById('library-count');
  const followingCountEl = document.getElementById('following-count');

  // Library elements
  const libraryGrid = document.getElementById('library-grid');
  const libraryEmpty = document.getElementById('library-empty');
  const libraryStats = document.getElementById('library-stats');
  const librarySortSelect = document.getElementById('library-sort-select');
  const librarySearchInput = document.getElementById('library-search-input');
  const libraryTypeFilters = document.getElementById('library-type-filters');
  const libraryArtistBackBtn = document.getElementById('library-artist-back-btn');
  const libraryBackLabel = document.getElementById('library-back-label');
  let libraryFilter = 'all';
  let libraryArtistFilter = 'all';
  let libraryGenreFilter = 'all';
  let libraryQuery = '';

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
  const radarTagSelect = document.getElementById('radar-tag-select');
  const radarWindowSelect = document.getElementById('radar-window-select');
  const radarTypeFilters = document.getElementById('radar-type-filters');
  const markAllSeenBtn = document.getElementById('mark-all-seen-btn');

  // Tag modal elements
  const tagModal = document.getElementById('tag-modal');
  const tagModalCloseBtn = document.getElementById('tag-modal-close-btn');
  const tagModalSubtitle = document.getElementById('tag-modal-subtitle');
  const tagModalPresets = document.getElementById('tag-modal-presets');
  const tagModalForm = document.getElementById('tag-modal-form');
  const tagModalInput = document.getElementById('tag-modal-input');
  const followingTagFilters = document.getElementById('following-tag-filters');
  let activeTagArtistId = null;
  let followingTagFilter = 'all';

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
  const audioPlayBtn = document.getElementById('audio-play-btn');
  const audioProgressWrap = document.getElementById('audio-progress-wrap');
  const audioProgressFill = document.getElementById('audio-progress-fill');
  const audioTime = document.getElementById('audio-time');
  const audioCloseBtn = document.getElementById('audio-close-btn');

  // Mobile sidebar drawer elements
  const appSidebar = document.getElementById('app-sidebar');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const sidebarCloseBtn = document.getElementById('sidebar-close-btn');

  // Backup & Sync elements
  const exportBtn = document.getElementById('export-btn');
  const importInput = document.getElementById('import-input');
  const syncOpenBtn = document.getElementById('sync-open-btn');
  const syncModal = document.getElementById('sync-modal');
  const syncModalCloseBtn = document.getElementById('sync-modal-close-btn');
  const syncGistIdInput = document.getElementById('sync-gist-id');
  const syncTokenInput = document.getElementById('sync-token');
  const syncAutoCheckbox = document.getElementById('sync-auto-checkbox');
  const syncStatusLine = document.getElementById('sync-status-line');
  const syncPullBtn = document.getElementById('sync-pull-btn');
  const syncPushBtn = document.getElementById('sync-push-btn');
  const syncClearBtn = document.getElementById('sync-clear-btn');

  const SYNC_STORAGE_KEY = 'droppulse_sync_v1';
  let syncConfig = loadSyncConfig();
  let autoSyncTimer = null;
  let isPullingSync = false;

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

    // First-run: start empty so user picks their starting artists on the Setup page
    return {
      ...defaultState,
      followedArtists: [],
      discographies: {},
      seenReleaseIds: [],
      onboardingCompleted: false
    };
  }

  function loadSyncConfig() {
    try {
      const raw = localStorage.getItem(SYNC_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return { gistId: '', token: '', autoSync: false, lastSyncedAt: '' };
  }

  function saveSyncConfig() {
    try {
      localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(syncConfig));
    } catch {
      // ignore
    }
  }

  function updateSyncStatusUi() {
    if (!syncConfig.gistId || !syncConfig.token) {
      syncStatusLine.textContent = 'Not configured';
      return;
    }
    syncStatusLine.textContent = syncConfig.lastSyncedAt
      ? `Connected • Last synced: ${new Date(syncConfig.lastSyncedAt).toLocaleString()}`
      : 'Connected • Ready to sync';
  }

  function openSyncModal() {
    closeMobileSidebar();
    syncGistIdInput.value = syncConfig.gistId || '';
    syncTokenInput.value = syncConfig.token || '';
    syncAutoCheckbox.checked = Boolean(syncConfig.autoSync);
    updateSyncStatusUi();
    syncModal.classList.remove('hidden');
  }

  function readSyncInputs() {
    syncConfig.gistId = syncGistIdInput.value.trim();
    syncConfig.token = syncTokenInput.value.trim();
    syncConfig.autoSync = syncAutoCheckbox.checked;
    saveSyncConfig();
  }

  async function pullFromGist(silent = false) {
    if (!syncConfig.gistId || !syncConfig.token) {
      if (!silent) showToast('Enter both Gist ID and GitHub Token');
      return false;
    }
    isPullingSync = true;
    try {
      const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(syncConfig.gistId)}`, {
        headers: {
          Authorization: `Bearer ${syncConfig.token}`,
          Accept: 'application/vnd.github+json'
        }
      });
      if (!res.ok) throw new Error(`GitHub HTTP ${res.status}`);
      const data = await res.json();
      const fileEntry = data.files?.['droppulse-sync.json'] || Object.values(data.files || {})[0];
      if (!fileEntry?.content) {
        if (!silent) showToast('Gist is empty — try pushing from your primary device first');
        return false;
      }

      const remote = JSON.parse(fileEntry.content);
      if (Array.isArray(remote.followedArtists)) {
        state.followedArtists = remote.followedArtists.map((a) => ({ ...a, id: String(a.id) }));
        state.onboardingCompleted = true;
      }
      if (Array.isArray(remote.listenLater)) {
        state.listenLater = remote.listenLater;
      }
      if (Array.isArray(remote.seenReleaseIds)) {
        state.seenReleaseIds = remote.seenReleaseIds;
      }
      if (Array.isArray(remote.listenedReleaseIds)) {
        state.listenedReleaseIds = remote.listenedReleaseIds;
      }
      if (Array.isArray(remote.favoriteReleaseIds)) {
        state.favoriteReleaseIds = remote.favoriteReleaseIds;
      }
      if (remote.listenedLibrary && typeof remote.listenedLibrary === 'object') {
        state.listenedLibrary = remote.listenedLibrary;
      }
      if (remote.albumReviews && typeof remote.albumReviews === 'object') {
        state.albumReviews = remote.albumReviews;
      }

      syncConfig.lastSyncedAt = new Date().toISOString();
      saveSyncConfig();
      updateSyncStatusUi();
      saveState();

      if (currentView === 'setup' && state.followedArtists.length > 0) {
        switchView('radar');
      }
      renderAll();
      refreshFollowedReleases(true);
      if (!silent) showToast(`Synced ${state.followedArtists.length} followed artists from Gist`);
      return true;
    } catch (err) {
      if (!silent) showToast(`Sync pull failed: ${err.message}`);
      return false;
    } finally {
      isPullingSync = false;
    }
  }

  async function pushToGist(silent = false) {
    if (!syncConfig.gistId || !syncConfig.token) {
      if (!silent) showToast('Enter both Gist ID and GitHub Token');
      return false;
    }
    try {
      const getRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(syncConfig.gistId)}`, {
        headers: {
          Authorization: `Bearer ${syncConfig.token}`,
          Accept: 'application/vnd.github+json'
        }
      });
      if (!getRes.ok) throw new Error(`GitHub HTTP ${getRes.status}`);
      const gistData = await getRes.json();
      const existingFilename = gistData.files?.['droppulse-sync.json']
        ? 'droppulse-sync.json'
        : Object.keys(gistData.files || {})[0] || 'droppulse-sync.json';

      const payload = {
        followedArtists: state.followedArtists,
        listenLater: state.listenLater,
        seenReleaseIds: state.seenReleaseIds,
        listenedReleaseIds: state.listenedReleaseIds,
        listenedLibrary: state.listenedLibrary,
        favoriteReleaseIds: state.favoriteReleaseIds,
        albumReviews: state.albumReviews,
        updatedAt: new Date().toISOString()
      };

      const patchRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(syncConfig.gistId)}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${syncConfig.token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          files: {
            [existingFilename]: {
              content: JSON.stringify(payload, null, 2)
            }
          }
        })
      });
      if (!patchRes.ok) throw new Error(`GitHub HTTP ${patchRes.status}`);

      syncConfig.lastSyncedAt = new Date().toISOString();
      saveSyncConfig();
      updateSyncStatusUi();
      if (!silent) showToast('Pushed library to GitHub Gist');
      return true;
    } catch (err) {
      if (!silent) showToast(`Sync push failed: ${err.message}`);
      return false;
    }
  }

  function scheduleAutoSync() {
    if (isPullingSync || !syncConfig.autoSync || !syncConfig.gistId || !syncConfig.token) return;
    clearTimeout(autoSyncTimer);
    autoSyncTimer = setTimeout(() => {
      pushToGist(true);
    }, 1500);
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      scheduleAutoSync();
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

  function openMobileSidebar() {
    appSidebar.classList.add('open');
    sidebarBackdrop.classList.remove('hidden');
    mobileMenuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeMobileSidebar() {
    appSidebar.classList.remove('open');
    sidebarBackdrop.classList.add('hidden');
    mobileMenuBtn.setAttribute('aria-expanded', 'false');
  }

  function isPinned(artistId) {
    return Boolean(state.followedArtists.find((a) => a.id === String(artistId))?.pinned);
  }

  function togglePinArtist(artistId) {
    const artist = state.followedArtists.find((a) => a.id === String(artistId));
    if (!artist) return;
    artist.pinned = !artist.pinned;
    saveState();
    showToast(artist.pinned ? `Pinned ${artist.name} to sidebar` : `Unpinned ${artist.name}`);
    renderAll();
  }

  function switchView(viewName) {
    closeMobileSidebar();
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

    if (viewName === 'setup') renderSetup();
    if (viewName === 'radar') renderRadar();
    if (viewName === 'upcoming') renderUpcoming();
    if (viewName === 'listen-later') renderListenLater();
    if (viewName === 'library') renderLibrary();
    if (viewName === 'charts') renderCharts();
    if (viewName === 'recommendations') renderRecommendations();
    if (viewName === 'discover') renderDiscover();
    if (viewName === 'following') renderFollowing();
  }

  function renderSetup() {
    const list = setupSearchResults !== null ? setupSearchResults : window.SEED_DATA?.featuredArtists || [];
    setupSelectedCount.textContent = `${setupSelectedMap.size} selected`;

    if (list.length === 0) {
      setupGrid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <div class="empty-icon">🔍</div>
          <h3>No artists found</h3>
          <p>Try another artist name.</p>
        </div>
      `;
      return;
    }

    setupGrid.innerHTML = list
      .map((artist) => {
        const isSelected = setupSelectedMap.has(String(artist.id));
        const cover = artist.coverUrl || artist.releases?.[0]?.coverUrl || '';
        return `
          <article class="artist-card ${isSelected ? 'selected' : ''}" data-setup-id="${escapeHtml(artist.id)}">
            <div class="artist-card-top">
              ${
                cover
                  ? `<img class="artist-avatar" src="${escapeHtml(cover)}" alt="${escapeHtml(artist.name)}" loading="lazy" />`
                  : `<div class="artist-avatar">${escapeHtml(getInitials(artist.name))}</div>`
              }
              <div class="artist-info">
                <div class="artist-name">${escapeHtml(artist.name)}</div>
                <div class="artist-genre">${escapeHtml(artist.genre || 'Music')}</div>
              </div>
            </div>
            <div class="artist-card-actions">
              <button class="follow-btn ${isSelected ? 'following' : ''}" data-action="toggle-select">
                ${isSelected ? 'Selected ✓' : '+ Select'}
              </button>
            </div>
          </article>
        `;
      })
      .join('');

    setupGrid.querySelectorAll('.artist-card').forEach((card) => {
      const id = card.dataset.setupId;
      const artist = list.find((a) => String(a.id) === id);
      if (!artist) return;
      card.addEventListener('click', () => {
        if (setupSelectedMap.has(id)) {
          setupSelectedMap.delete(id);
        } else {
          setupSelectedMap.set(id, artist);
        }
        renderSetup();
      });
    });
  }

  async function renderCharts() {
    const rawChartType = state.preferences.chartType;
    const chartType = rawChartType === 'topalbums' ? 'topalbums' : 'billboard-hot-100';
    const isBillboard = chartType === 'billboard-hot-100';
    chartsCountrySelect.classList.toggle('hidden', isBillboard);
    chartsCountrySelect.value = state.preferences.chartCountry || 'us';
    chartsTypeFilters.querySelectorAll('.chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.chartType === chartType);
    });

    chartsEmpty.classList.add('hidden');
    chartsList.innerHTML = Array.from({ length: 6 }, () => '<div class="skeleton" style="min-height:84px;"></div>').join('');

    let items = [];
    if (isBillboard) {
      const bb = await window.MusicAPI.fetchBillboardHot100();
      items = bb.entries;
    } else {
      items = await window.MusicAPI.fetchGlobalCharts(
        state.preferences.chartCountry || 'us',
        chartType
      );
    }

    if (items.length === 0) {
      chartsList.innerHTML = '';
      chartsEmpty.classList.remove('hidden');
      return;
    }

    chartsList.innerHTML = items
      .map((item) => {
        const following = item.artistId ? isFollowing(item.artistId) : state.followedArtists.some((a) => a.name.toLowerCase() === item.artistName.toLowerCase());
        const coverHtml = item.coverUrl
          ? `<img class="chart-cover" src="${escapeHtml(item.coverUrl)}" alt="${escapeHtml(item.title)}" loading="lazy" />`
          : `<div class="chart-cover" style="display:grid;place-items:center;font-weight:800;color:var(--accent-cyan);font-size:1rem;">${escapeHtml(getInitials(item.artistName))}</div>`;
        const metaText = item.type === 'billboard'
          ? `${item.lastWeek ? `Last wk: #${item.lastWeek}` : 'New entry'} • Peak: #${item.peak || item.rank} • ${item.weeksOnChart || 1} wk${item.weeksOnChart === 1 ? '' : 's'}`
          : `${escapeHtml(item.genre || 'Music')}${item.releaseDate ? ` • ${formatDate(item.releaseDate)}` : ''}`;

        return `
          <div class="chart-row" data-chart-id="${escapeHtml(item.id)}">
            <div class="chart-rank">#${item.rank}</div>
            ${coverHtml}
            <div class="chart-info">
              <div class="chart-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
              <div class="chart-artist">${escapeHtml(item.artistName)}</div>
              <div class="chart-genre">${metaText}</div>
            </div>
            <div class="chart-actions">
              <button class="follow-btn ${following ? 'following' : ''}" data-action="chart-follow">
                ${following ? 'Following ✓' : '+ Follow'}
              </button>
              <button class="discography-btn" data-action="chart-open">
                ${item.type === 'album' ? 'Album' : 'Artist'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    chartsList.querySelectorAll('.chart-row').forEach((row) => {
      const item = items.find((i) => i.id === row.dataset.chartId);
      if (!item) return;

      row.querySelector('[data-action="chart-follow"]').addEventListener('click', async () => {
        let artistId = item.artistId;
        let artistObj = { id: artistId, name: item.artistName, genre: item.genre, coverUrl: item.coverUrl };
        if (!artistId) {
          const found = await window.MusicAPI.searchArtists(item.artistName);
          if (found[0]) artistObj = { ...found[0], coverUrl: item.coverUrl };
        }
        if (artistObj.id) {
          await toggleFollow(artistObj);
          renderCharts();
        } else {
          showToast(`Could not resolve artist "${item.artistName}"`);
        }
      });

      row.querySelector('[data-action="chart-open"]').addEventListener('click', async () => {
        if (item.type === 'album') {
          openAlbumModal(item);
        } else if (item.artistId) {
          openArtistDiscography({ id: item.artistId, name: item.artistName, genre: item.genre, coverUrl: item.coverUrl });
        } else {
          const found = await window.MusicAPI.searchArtists(item.artistName);
          if (found[0]) openArtistDiscography(found[0]);
        }
      });
    });
  }

  async function renderRecommendations(forceRefresh = false) {
    if (state.followedArtists.length === 0) {
      recommendationsGrid.innerHTML = '';
      recommendationsEmpty.classList.remove('hidden');
      return;
    }

    recommendationsEmpty.classList.add('hidden');

    if (!cachedRecommendations || forceRefresh) {
      recommendationsGrid.innerHTML = Array.from({ length: 6 }, () => '<div class="skeleton"></div>').join('');
      cachedRecommendations = await window.MusicAPI.fetchRecommendations(state.followedArtists, state.mbCache);
    }

    // Filter out any artists that were just followed
    const list = cachedRecommendations.filter((a) => !isFollowing(a.id));

    if (list.length === 0) {
      recommendationsGrid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <div class="empty-icon">✨</div>
          <h3>No new recommendations right now</h3>
          <p>Click Refresh Picks or follow more artists in different genres.</p>
        </div>
      `;
      return;
    }

    recommendationsGrid.innerHTML = list.map((a) => createArtistCardHtml(a, a.reason)).join('');
    bindArtistCardEvents(recommendationsGrid, list);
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
      ${cover ? `<div class="ambient-cover-bg" style="background-image:url('${escapeHtml(cover)}')"></div>` : ''}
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
        ${following ? `<button class="pin-btn ${isPinned(artist.id) ? 'pinned' : ''}" id="hero-pin-btn" style="margin-left:8px;">${isPinned(artist.id) ? 'Pinned ✓' : 'Pin'}</button>` : ''}
        ${following ? `<button class="discography-btn" id="hero-tag-btn" style="margin-left:8px;">+ Tag</button>` : ''}
      </div>
    `;

    document.getElementById('hero-follow-btn').addEventListener('click', () => {
      toggleFollow(artist);
      renderArtistHero(artist, releases, mbInfo);
    });

    const heroPinBtn = document.getElementById('hero-pin-btn');
    if (heroPinBtn) {
      heroPinBtn.addEventListener('click', () => {
        togglePinArtist(artist.id);
        renderArtistHero(artist, releases, mbInfo);
      });
    }

    const heroTagBtn = document.getElementById('hero-tag-btn');
    if (heroTagBtn) {
      heroTagBtn.addEventListener('click', () => openTagModal(artist.id));
    }
  }

  const discographyProgressEl = document.getElementById('discography-progress');

  function isFavoriteRelease(releaseId) {
    return (state.favoriteReleaseIds || []).includes(String(releaseId));
  }

  function toggleFavoriteRelease(release) {
    const id = String(release.id);
    if (!Array.isArray(state.favoriteReleaseIds)) state.favoriteReleaseIds = [];
    if (isFavoriteRelease(id)) {
      state.favoriteReleaseIds = state.favoriteReleaseIds.filter((rId) => rId !== id);
      showToast(`Removed "${release.title}" from Favorites`);
    } else {
      state.favoriteReleaseIds.push(id);
      // Also ensure it's in Library if favorited
      if (!isListened(id)) {
        if (!Array.isArray(state.listenedReleaseIds)) state.listenedReleaseIds = [];
        state.listenedReleaseIds.push(id);
        recordListenedRelease(release);
        removeFromListenLaterIfPresent(id);
      }
      showToast(`Added "${release.title}" to Favorites ♥`);
    }
    saveState();
    updateNavCounts();
    if (currentView === 'library') renderLibrary();
    if (currentView === 'artist') renderDiscographyGrid(getMergedArtistReleases(activeArtistId));
    if (currentView === 'radar') renderRadar();
  }

  function isListened(releaseId) {
    return (state.listenedReleaseIds || []).includes(String(releaseId));
  }

  function recordListenedRelease(release) {
    if (!release || !release.id) return;
    if (!state.listenedLibrary || typeof state.listenedLibrary !== 'object') {
      state.listenedLibrary = {};
    }
    const id = String(release.id);
    state.listenedLibrary[id] = {
      id,
      artistId: String(release.artistId || ''),
      artistName: release.artistName || 'Unknown Artist',
      title: release.title || 'Untitled',
      type: release.type || 'album',
      releaseDate: release.releaseDate || '',
      trackCount: release.trackCount || 0,
      genre: release.genre || 'Music',
      coverUrl: release.coverUrl || '',
      externalUrl: release.externalUrl || '',
      listenedAt: state.listenedLibrary[id]?.listenedAt || Date.now()
    };
  }

  function removeFromListenLaterIfPresent(releaseId) {
    const id = String(releaseId);
    if (!isInListenLater(id)) return false;
    state.listenLater = state.listenLater.filter((r) => r.id !== id);
    const modalBookmarkBtn = document.getElementById('modal-bookmark-btn');
    if (modalBookmarkBtn) {
      modalBookmarkBtn.textContent = '+ Listen Later';
    }
    return true;
  }

  function toggleListened(release) {
    const id = String(release.id);
    if (!Array.isArray(state.listenedReleaseIds)) state.listenedReleaseIds = [];
    if (isListened(id)) {
      state.listenedReleaseIds = state.listenedReleaseIds.filter((rId) => rId !== id);
      showToast(`Unmarked "${release.title}" as listened`);
    } else {
      state.listenedReleaseIds.push(id);
      recordListenedRelease(release);
      const removedFromQueue = removeFromListenLaterIfPresent(id);
      showToast(
        removedFromQueue
          ? `Marked "${release.title}" as listened & removed from Listen Later ✓`
          : `Marked "${release.title}" as listened ✓`
      );
    }
    saveState();
    updateNavCounts();
    if (currentView === 'artist') {
      renderDiscographyGrid(getMergedArtistReleases(activeArtistId));
    } else if (currentView === 'radar') {
      renderRadar();
    } else if (currentView === 'listen-later') {
      renderListenLater();
    } else if (currentView === 'library') {
      renderLibrary();
    }
  }

  function getAlbumReview(releaseId) {
    return (state.albumReviews || {})[String(releaseId)] || { rating: 0, note: '' };
  }

  function saveAlbumReview(releaseId, rating, note) {
    if (!state.albumReviews || typeof state.albumReviews !== 'object') {
      state.albumReviews = {};
    }
    const id = String(releaseId);
    const cleanNote = String(note || '').trim();
    if (!rating && !cleanNote) {
      delete state.albumReviews[id];
    } else {
      state.albumReviews[id] = {
        rating: Number(rating || 0),
        note: cleanNote,
        updatedAt: Date.now()
      };
    }
    saveState();
    if (currentView === 'artist') {
      renderDiscographyGrid(getMergedArtistReleases(activeArtistId));
    } else if (currentView === 'radar') {
      renderRadar();
    } else if (currentView === 'listen-later') {
      renderListenLater();
    } else if (currentView === 'library') {
      renderLibrary();
    }
  }

  function renderDiscographyProgress(groupedReleases) {
    if (!groupedReleases || groupedReleases.length === 0) {
      discographyProgressEl.classList.add('hidden');
      return;
    }
    const total = groupedReleases.length;
    const listenedCount = groupedReleases.filter((r) => {
      if (isListened(r.id)) return true;
      return Array.isArray(r.editions) && r.editions.some((ed) => isListened(ed.id));
    }).length;
    const pct = Math.round((listenedCount / total) * 100);

    // Compute artist's average rating across all rated releases in their discography
    const ratings = [];
    for (const r of groupedReleases) {
      const candidates = [r, ...(r.editions || [])];
      const best = candidates.reduce((max, item) => Math.max(max, getAlbumReview(item.id).rating || 0), 0);
      if (best > 0) ratings.push(best);
    }
    const avgStr = ratings.length
      ? `${(ratings.reduce((s, v) => s + v, 0) / ratings.length).toFixed(1)} ★`
      : 'Unrated';

    discographyProgressEl.classList.remove('hidden');
    discographyProgressEl.innerHTML = `
      <div class="progress-header">
        <span>Discography Progress • Avg Rating: <strong style="color:var(--accent-amber);">${avgStr}</strong></span>
        <span><strong>${listenedCount} / ${total}</strong> releases listened (${pct}%)</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width: ${pct}%"></div>
      </div>
    `;
  }

  function applyReleaseLayout() {
    const layout = state.preferences.releaseLayout || 'grid';
    document.querySelectorAll('.layout-toggle .layout-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.layout === layout);
    });
    discographyGrid.classList.toggle('list-view', layout === 'list');
    const isLibCardGrid = (libraryFilter === 'artists' && libraryArtistFilter === 'all') ||
      (libraryFilter === 'genres' && libraryGenreFilter === 'all');
    libraryGrid.classList.toggle('list-view', layout === 'list' && !isLibCardGrid);
  }

  function renderDiscographyGrid(releases) {
    applyReleaseLayout();
    const groupedAll = window.MusicAPI.groupDiscographyEditions(releases);
    renderDiscographyProgress(groupedAll);
    let list = [...groupedAll];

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

  function getLibraryReleases() {
    const ids = new Set((state.listenedReleaseIds || []).map(String));
    const resolved = new Map();

    for (const rel of Object.values(state.listenedLibrary || {})) {
      if (ids.has(String(rel.id))) resolved.set(String(rel.id), rel);
    }
    for (const disc of Object.values(state.discographies || {})) {
      for (const rel of disc?.releases || []) {
        if (ids.has(String(rel.id)) && !resolved.has(String(rel.id))) {
          resolved.set(String(rel.id), rel);
        }
      }
    }
    for (const rel of state.listenLater || []) {
      if (ids.has(String(rel.id)) && !resolved.has(String(rel.id))) {
        resolved.set(String(rel.id), rel);
      }
    }
    for (const artist of window.SEED_DATA?.featuredArtists || []) {
      for (const rel of artist.releases || []) {
        if (ids.has(String(rel.id)) && !resolved.has(String(rel.id))) {
          resolved.set(String(rel.id), { ...rel, artistId: artist.id, artistName: artist.name });
        }
      }
    }
    return Array.from(resolved.values());
  }

  function renderLibrary() {
    const allListened = getLibraryReleases();
    libraryCountEl.textContent = allListened.length;
    librarySortSelect.value = state.preferences.librarySort || 'rating-desc';
    libraryTypeFilters.querySelectorAll('.chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.filter === libraryFilter);
    });

    const ratedItems = allListened.filter((r) => getAlbumReview(r.id).rating > 0);

    libraryStats.innerHTML = `
      <div class="stat-card">
        <div class="stat-label">Listened Releases</div>
        <div class="stat-value">${allListened.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Rated Albums</div>
        <div class="stat-value">${ratedItems.length}</div>
      </div>
    `;

    // Artists tab inside Library
    if (libraryFilter === 'artists' && libraryArtistFilter === 'all') {
      libraryGrid.classList.remove('list-view');
      libraryArtistBackBtn.classList.add('hidden');
      if (allListened.length === 0) {
        libraryGrid.innerHTML = '';
        libraryEmpty.classList.remove('hidden');
        return;
      }
      libraryEmpty.classList.add('hidden');

      const artistMap = new Map();
      for (const rel of allListened) {
        const name = rel.artistName || 'Unknown Artist';
        if (!artistMap.has(name)) {
          artistMap.set(name, {
            id: rel.artistId || name,
            name,
            genre: rel.genre || 'Music',
            coverUrl: rel.coverUrl || '',
            releases: []
          });
        }
        const entry = artistMap.get(name);
        entry.releases.push(rel);
        if (!entry.coverUrl && rel.coverUrl) entry.coverUrl = rel.coverUrl;
      }

      const artists = Array.from(artistMap.values()).sort((a, b) => a.name.localeCompare(b.name));
      libraryGrid.innerHTML = artists
        .map((a) => {
          const rated = a.releases.filter((r) => getAlbumReview(r.id).rating > 0);
          const avg = rated.length
            ? (rated.reduce((s, r) => s + getAlbumReview(r.id).rating, 0) / rated.length).toFixed(1)
            : '';
          return `
            <article class="artist-card" data-lib-artist="${escapeHtml(a.name)}" style="cursor:pointer;">
              <div class="artist-card-top">
                ${
                  a.coverUrl
                    ? `<img class="artist-avatar" src="${escapeHtml(a.coverUrl)}" alt="${escapeHtml(a.name)}" loading="lazy" />`
                    : `<div class="artist-avatar">${escapeHtml(getInitials(a.name))}</div>`
                }
                <div class="artist-info">
                  <div class="artist-name">${escapeHtml(a.name)}</div>
                  <div class="artist-genre">${a.releases.length} listened release${a.releases.length === 1 ? '' : 's'}${avg ? ` • ★ ${avg}` : ''}</div>
                </div>
              </div>
              <div class="artist-card-actions">
                <button class="discography-btn" style="width:100%;" data-action="view-lib-albums">View Library Albums</button>
              </div>
            </article>
          `;
        })
        .join('');

      libraryGrid.querySelectorAll('.artist-card').forEach((card) => {
        card.addEventListener('click', () => {
          libraryArtistFilter = card.dataset.libArtist;
          renderLibrary();
        });
      });
      return;
    }

    // Genres tab inside Library
    if (libraryFilter === 'genres' && libraryGenreFilter === 'all') {
      libraryGrid.classList.remove('list-view');
      libraryArtistBackBtn.classList.add('hidden');
      if (allListened.length === 0) {
        libraryGrid.innerHTML = '';
        libraryEmpty.classList.remove('hidden');
        return;
      }
      libraryEmpty.classList.add('hidden');

      const genreMap = new Map();
      for (const rel of allListened) {
        const gName = rel.genre || 'Music';
        if (!genreMap.has(gName)) {
          genreMap.set(gName, {
            name: gName,
            coverUrl: rel.coverUrl || '',
            releases: []
          });
        }
        const entry = genreMap.get(gName);
        entry.releases.push(rel);
        if (!entry.coverUrl && rel.coverUrl) entry.coverUrl = rel.coverUrl;
      }

      const genres = Array.from(genreMap.values()).sort((a, b) => a.name.localeCompare(b.name));
      libraryGrid.innerHTML = genres
        .map((g) => {
          const rated = g.releases.filter((r) => getAlbumReview(r.id).rating > 0);
          const avg = rated.length
            ? (rated.reduce((s, r) => s + getAlbumReview(r.id).rating, 0) / rated.length).toFixed(1)
            : '';
          return `
            <article class="artist-card" data-lib-genre="${escapeHtml(g.name)}" style="cursor:pointer;">
              <div class="artist-card-top">
                ${
                  g.coverUrl
                    ? `<img class="artist-avatar" src="${escapeHtml(g.coverUrl)}" alt="${escapeHtml(g.name)}" loading="lazy" />`
                    : `<div class="artist-avatar">${escapeHtml(getInitials(g.name))}</div>`
                }
                <div class="artist-info">
                  <div class="artist-name">${escapeHtml(g.name)}</div>
                  <div class="artist-genre">${g.releases.length} listened release${g.releases.length === 1 ? '' : 's'}${avg ? ` • ★ ${avg}` : ''}</div>
                </div>
              </div>
              <div class="artist-card-actions">
                <button class="discography-btn" style="width:100%;" data-action="view-lib-genre">View Genre Albums</button>
              </div>
            </article>
          `;
        })
        .join('');

      libraryGrid.querySelectorAll('.artist-card').forEach((card) => {
        card.addEventListener('click', () => {
          libraryGenreFilter = card.dataset.libGenre;
          renderLibrary();
        });
      });
      return;
    }

    applyReleaseLayout();
    const hasSubFilter = libraryArtistFilter !== 'all' || libraryGenreFilter !== 'all';
    libraryArtistBackBtn.classList.toggle('hidden', !hasSubFilter);
    if (libraryGenreFilter !== 'all') {
      libraryBackLabel.textContent = 'All Library Genres';
    } else {
      libraryBackLabel.textContent = 'All Library Artists';
    }

    let list = [...allListened];
    if (libraryArtistFilter !== 'all') {
      list = list.filter((r) => (r.artistName || 'Unknown Artist') === libraryArtistFilter);
    }
    if (libraryGenreFilter !== 'all') {
      list = list.filter((r) => (r.genre || 'Music') === libraryGenreFilter);
    }
    if (libraryFilter === 'album' || libraryFilter === 'single') {
      list = list.filter((r) => r.type === libraryFilter);
    } else if (libraryFilter === 'rated') {
      list = list.filter((r) => getAlbumReview(r.id).rating > 0);
    } else if (libraryFilter === 'favorites') {
      list = list.filter((r) => isFavoriteRelease(r.id));
    }

    if (libraryQuery.trim()) {
      const q = libraryQuery.trim().toLowerCase();
      list = list.filter((r) => {
        const note = (getAlbumReview(r.id).note || '').toLowerCase();
        return (
          (r.title || '').toLowerCase().includes(q) ||
          (r.artistName || '').toLowerCase().includes(q) ||
          (r.genre || '').toLowerCase().includes(q) ||
          note.includes(q)
        );
      });
    }

    const sortMode = state.preferences.librarySort || 'rating-desc';
    if (sortMode === 'rating-desc') {
      list.sort((a, b) => {
        const diff = getAlbumReview(b.id).rating - getAlbumReview(a.id).rating;
        return diff !== 0 ? diff : (b.releaseDate || '').localeCompare(a.releaseDate || '');
      });
    } else if (sortMode === 'rating-asc') {
      list.sort((a, b) => {
        const rA = getAlbumReview(a.id).rating || 99;
        const rB = getAlbumReview(b.id).rating || 99;
        return rA !== rB ? rA - rB : (b.releaseDate || '').localeCompare(a.releaseDate || '');
      });
    } else if (sortMode === 'artist-asc') {
      list.sort((a, b) => (a.artistName || '').localeCompare(b.artistName || '') || (b.releaseDate || '').localeCompare(a.releaseDate || ''));
    } else if (sortMode === 'date-desc') {
      list.sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''));
    } else if (sortMode === 'date-asc') {
      list.sort((a, b) => (a.releaseDate || '').localeCompare(b.releaseDate || ''));
    } else if (sortMode === 'title-asc') {
      list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    }

    if (list.length === 0) {
      libraryGrid.innerHTML = '';
      libraryEmpty.classList.remove('hidden');
      return;
    }

    libraryEmpty.classList.add('hidden');
    libraryGrid.innerHTML = list.map((r) => createReleaseCardHtml(r, {})).join('');
    bindReleaseCardEvents(libraryGrid, list);
  }

  function updateNavCounts() {
    followingCountEl.textContent = state.followedArtists.length;
    upcomingCountEl.textContent = getUpcomingReleases().length;
    listenLaterCountEl.textContent = state.listenLater.length;
    libraryCountEl.textContent = getLibraryReleases().length;
  }

  function getAllCustomTags() {
    const set = new Set();
    for (const a of state.followedArtists) {
      for (const t of a.tags || []) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  function renderTagFilterControls() {
    const tags = getAllCustomTags();

    // Update Radar Tag Select
    const currentRadarTag = state.preferences.radarTag || 'all';
    radarTagSelect.innerHTML = `<option value="all">All Tags</option>` +
      tags.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
    radarTagSelect.value = tags.includes(currentRadarTag) ? currentRadarTag : 'all';
    if (radarTagSelect.value !== currentRadarTag) {
      state.preferences.radarTag = 'all';
    }

    // Update Following Tag Filter Chips
    if (!tags.includes(followingTagFilter)) followingTagFilter = 'all';
    followingTagFilters.innerHTML = `<button class="chip ${followingTagFilter === 'all' ? 'active' : ''}" data-tag="all">All Artists</button>` +
      tags.map((t) => `<button class="chip ${followingTagFilter === t ? 'active' : ''}" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join('');

    followingTagFilters.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        followingTagFilter = chip.dataset.tag;
        renderFollowing();
      });
    });
  }

  function toggleArtistTag(artistId, tag) {
    const clean = tag.trim();
    if (!clean) return;
    const artist = state.followedArtists.find((a) => a.id === String(artistId));
    if (!artist) return;
    if (!Array.isArray(artist.tags)) artist.tags = [];
    if (artist.tags.includes(clean)) {
      artist.tags = artist.tags.filter((t) => t !== clean);
    } else {
      artist.tags.push(clean);
    }
    saveState();
    renderTagFilterControls();
    renderAll();
  }

  function openTagModal(artistId) {
    const artist = state.followedArtists.find((a) => a.id === String(artistId));
    if (!artist) return;
    activeTagArtistId = artist.id;
    tagModalSubtitle.textContent = `Organize ${artist.name} with custom tags.`;
    tagModalInput.value = '';
    renderTagModalPresets();
    tagModal.classList.remove('hidden');
  }

  function renderTagModalPresets() {
    const artist = state.followedArtists.find((a) => a.id === activeTagArtistId);
    if (!artist) return;
    const artistTags = new Set(artist.tags || []);
    const allTags = new Set(['Favorites', 'Must-Listen', 'Workout', 'Chill', ...getAllCustomTags()]);

    tagModalPresets.innerHTML = Array.from(allTags)
      .map(
        (t) => `<button type="button" class="tag-preset-btn ${artistTags.has(t) ? 'active' : ''}" data-preset-tag="${escapeHtml(t)}">${artistTags.has(t) ? '✓ ' : '+ '}${escapeHtml(t)}</button>`
      )
      .join('');

    tagModalPresets.querySelectorAll('.tag-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        toggleArtistTag(activeTagArtistId, btn.dataset.presetTag);
        renderTagModalPresets();
      });
    });
  }

  function getRadarReleases() {
    const selectedTag = state.preferences.radarTag || 'all';
    const followedList = selectedTag === 'all'
      ? state.followedArtists
      : state.followedArtists.filter((a) => Array.isArray(a.tags) && a.tags.includes(selectedTag));
    const followedIds = new Set(followedList.map((a) => a.id));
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
    renderTagFilterControls();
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
    const favorited = isFavoriteRelease(release.id);
    const listened = isListened(release.id) || (Array.isArray(release.editions) && release.editions.some((ed) => isListened(ed.id)));
    const review = getAlbumReview(release.id);
    const editionsCount = release.editions ? release.editions.length : 0;

    const coverHtml = release.coverUrl
      ? `<img class="release-cover" src="${escapeHtml(release.coverUrl)}" alt="${escapeHtml(release.title)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='grid';" />
         <div class="release-cover" style="display:none;place-items:center;font-weight:800;font-size:1.5rem;color:var(--text-muted);">${escapeHtml(getInitials(release.title))}</div>`
      : `<div class="release-cover" style="display:grid;place-items:center;font-weight:800;font-size:1.5rem;color:var(--text-muted);">${escapeHtml(getInitials(release.title))}</div>`;

    let rightBadge = '';
    if (isUpcoming) {
      rightBadge = `<span class="countdown-badge">${escapeHtml(getCountdownLabel(release.releaseDate))}</span>`;
    } else if (listened) {
      rightBadge = `<span class="listened-badge">✓ Listened</span>`;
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
            <span>${favorited ? `<span class="favorite-badge">♥</span> ` : ''}${review.rating ? `<span class="rating-badge">★ ${review.rating}</span> ` : ''}${release.trackCount ? `${release.trackCount} track${release.trackCount === 1 ? '' : 's'}` : ''}</span>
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
    const favorited = isFavoriteRelease(current.id);
    const listened = isListened(current.id);
    const review = getAlbumReview(current.id);
    const isUpcoming = Boolean(current.releaseDate && current.releaseDate > getTodayStr());

    albumModal.classList.remove('hidden');
    modalAlbumBody.innerHTML = `
      ${current.coverUrl ? `<div class="ambient-cover-bg" style="background-image:url('${escapeHtml(current.coverUrl)}')"></div>` : ''}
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
            <button class="secondary-btn" id="modal-listened-btn">${listened ? 'Listened ✓' : 'Mark Listened'}</button>
            <button class="secondary-btn ${favorited ? 'favorited' : ''}" id="modal-favorite-btn">${favorited ? '♥ Favorited' : '♡ Favorite'}</button>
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
      <div class="modal-review-box">
        <div class="modal-review-header">
          <span class="tracklist-title" style="margin-bottom:0;">Your Rating &amp; Review</span>
          <div class="star-rating" id="modal-star-rating" role="group" aria-label="Album rating">
            ${[1, 2, 3, 4, 5]
              .map((n) => {
                const fillPct = review.rating >= n ? 100 : review.rating >= n - 0.5 ? 50 : 0;
                return `
                  <span class="star-slot" data-slot="${n}">
                    <span class="star-base">★</span>
                    <span class="star-fill" style="width:${fillPct}%">★</span>
                    <button type="button" class="star-hit left" data-star="${n - 0.5}" aria-label="Rate ${n - 0.5} stars"></button>
                    <button type="button" class="star-hit right" data-star="${n}" aria-label="Rate ${n} star${n > 1 ? 's' : ''}"></button>
                  </span>
                `;
              })
              .join('')}
            <span class="star-score-label" id="modal-star-score">${review.rating ? `${review.rating} / 5` : 'Unrated'}</span>
          </div>
        </div>
        <textarea class="review-textarea" id="modal-review-note" placeholder="Write your thoughts or favorite tracks on this release...">${escapeHtml(review.note || '')}</textarea>
        <div class="review-actions">
          <button type="button" class="secondary-btn" id="modal-save-review-btn">Save Review</button>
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

    document.getElementById('modal-listened-btn').addEventListener('click', () => {
      toggleListened(current);
      const nowListened = isListened(current.id);
      document.getElementById('modal-listened-btn').textContent = nowListened ? 'Listened ✓' : 'Mark Listened';
    });

    document.getElementById('modal-favorite-btn').addEventListener('click', () => {
      toggleFavoriteRelease(current);
      const nowFav = isFavoriteRelease(current.id);
      const favBtn = document.getElementById('modal-favorite-btn');
      favBtn.classList.toggle('favorited', nowFav);
      favBtn.textContent = nowFav ? '♥ Favorited' : '♡ Favorite';
      if (isListened(current.id)) {
        document.getElementById('modal-listened-btn').textContent = 'Listened ✓';
      }
    });

    document.getElementById('modal-bookmark-btn').addEventListener('click', () => {
      toggleListenLater(current);
      const nowSaved = isInListenLater(current.id);
      document.getElementById('modal-bookmark-btn').textContent = nowSaved ? 'Saved in Queue ✓' : '+ Listen Later';
    });

    let currentRating = review.rating || 0;
    const starSlots = modalAlbumBody.querySelectorAll('.star-slot');
    const starHits = modalAlbumBody.querySelectorAll('.star-hit');
    const starScoreLabel = document.getElementById('modal-star-score');
    const starRatingWrap = document.getElementById('modal-star-rating');
    const noteInput = document.getElementById('modal-review-note');

    function updateStarUi(val) {
      starSlots.forEach((slot) => {
        const n = Number(slot.dataset.slot);
        const pct = val >= n ? 100 : val >= n - 0.5 ? 50 : 0;
        slot.querySelector('.star-fill').style.width = `${pct}%`;
      });
      starScoreLabel.textContent = val ? `${val} / 5` : 'Unrated';
    }

    starHits.forEach((btn) => {
      btn.addEventListener('mouseenter', () => updateStarUi(Number(btn.dataset.star)));
      btn.addEventListener('click', () => {
        const clicked = Number(btn.dataset.star);
        currentRating = currentRating === clicked ? 0 : clicked;
        updateStarUi(currentRating);
        if (currentRating > 0 && !isListened(current.id)) {
          if (!Array.isArray(state.listenedReleaseIds)) state.listenedReleaseIds = [];
          state.listenedReleaseIds.push(String(current.id));
          recordListenedRelease(current);
          removeFromListenLaterIfPresent(current.id);
          updateNavCounts();
          document.getElementById('modal-listened-btn').textContent = 'Listened ✓';
        }
        saveAlbumReview(current.id, currentRating, noteInput.value);
        showToast(currentRating ? `Rated ${currentRating} ★` : 'Cleared rating');
      });
    });

    starRatingWrap.addEventListener('mouseleave', () => updateStarUi(currentRating));

    document.getElementById('modal-save-review-btn').addEventListener('click', () => {
      saveAlbumReview(current.id, currentRating, noteInput.value);
      showToast('Saved review note');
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

  function formatSeconds(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const s = Math.floor(sec);
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, '0')}`;
  }

  function updateAudioPlayIcon() {
    audioPlayBtn.textContent = audioPlayer.paused ? '▶' : '⏸';
  }

  function playPreview(url, title, artist, cover) {
    audioCover.src = cover || '';
    audioTrackTitle.textContent = title;
    audioArtistName.textContent = artist;
    audioProgressFill.style.width = '0%';
    audioTime.textContent = '0:00 / 0:30';
    audioPlayer.src = url;
    audioBar.classList.remove('hidden');
    audioPlayer.play().then(updateAudioPlayIcon).catch(updateAudioPlayIcon);
  }

  audioPlayBtn.addEventListener('click', () => {
    if (audioPlayer.paused) {
      audioPlayer.play().catch(() => {});
    } else {
      audioPlayer.pause();
    }
  });

  audioPlayer.addEventListener('play', updateAudioPlayIcon);
  audioPlayer.addEventListener('pause', updateAudioPlayIcon);
  audioPlayer.addEventListener('ended', () => {
    updateAudioPlayIcon();
    audioProgressFill.style.width = '0%';
  });
  audioPlayer.addEventListener('timeupdate', () => {
    const dur = audioPlayer.duration || 30;
    const pct = Math.min(100, (audioPlayer.currentTime / dur) * 100);
    audioProgressFill.style.width = `${pct}%`;
    audioTime.textContent = `${formatSeconds(audioPlayer.currentTime)} / ${formatSeconds(dur)}`;
  });

  audioProgressWrap.addEventListener('click', (e) => {
    const rect = audioProgressWrap.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const dur = audioPlayer.duration || 30;
    audioPlayer.currentTime = ratio * dur;
  });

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
    renderTagFilterControls();
    followingCountEl.textContent = state.followedArtists.length;

    if (state.followedArtists.length === 0) {
      followingGrid.innerHTML = '';
      followingEmpty.classList.remove('hidden');
      return;
    }

    followingEmpty.classList.add('hidden');
    let list = [...state.followedArtists];
    if (followingTagFilter !== 'all') {
      list = list.filter((a) => Array.isArray(a.tags) && a.tags.includes(followingTagFilter));
    }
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

  function createArtistCardHtml(artist, recReason = '') {
    const following = isFollowing(artist.id);
    const followedRecord = state.followedArtists.find((a) => a.id === String(artist.id));
    const tags = followedRecord?.tags || [];
    const cachedDisc = state.discographies[artist.id];
    const latestRel = cachedDisc?.releases?.[0] || artist.releases?.[0];
    const cover = artist.coverUrl || latestRel?.coverUrl || '';

    const tagsRowHtml = following
      ? `<div class="artist-tags-row">
          ${tags.map((t) => `<span class="artist-tag-pill">${escapeHtml(t)}</span>`).join('')}
          <button class="tag-add-btn" data-action="tag">+ Tag</button>
        </div>`
      : '';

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
        ${recReason ? `<div class="rec-reason">${escapeHtml(recReason)}</div>` : ''}
        ${tagsRowHtml}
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
          ${following ? `<button class="pin-btn ${followedRecord?.pinned ? 'pinned' : ''}" data-action="pin" title="${followedRecord?.pinned ? 'Unpin from sidebar' : 'Pin to sidebar'}">${followedRecord?.pinned ? 'Pinned' : 'Pin'}</button>` : ''}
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
      const pinBtn = card.querySelector('[data-action="pin"]');
      if (pinBtn) {
        pinBtn.addEventListener('click', () => togglePinArtist(artist.id));
      }
      const tagBtn = card.querySelector('[data-action="tag"]');
      if (tagBtn) {
        tagBtn.addEventListener('click', () => openTagModal(artist.id));
      }
    });
  }

  function renderSidebarArtists() {
    followingCountEl.textContent = state.followedArtists.length;
    const pinned = state.followedArtists
      .filter((a) => a.pinned)
      .sort((a, b) => a.name.localeCompare(b.name));

    if (pinned.length === 0) {
      sidebarArtistsList.innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted);padding:4px 8px;">Pin favorite artists to keep them here</div>`;
      return;
    }

    sidebarArtistsList.innerHTML = pinned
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
    if (currentView === 'setup') renderSetup();
    if (currentView === 'radar') renderRadar();
    if (currentView === 'upcoming') renderUpcoming();
    if (currentView === 'listen-later') renderListenLater();
    if (currentView === 'library') renderLibrary();
    if (currentView === 'recommendations') renderRecommendations();
    if (currentView === 'discover') renderDiscover();
    if (currentView === 'following') renderFollowing();
  }

  // Event Listeners
  mobileMenuBtn.addEventListener('click', openMobileSidebar);
  sidebarCloseBtn.addEventListener('click', closeMobileSidebar);
  sidebarBackdrop.addEventListener('click', closeMobileSidebar);

  navBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.getElementById('empty-go-discover').addEventListener('click', () => switchView('discover'));
  document.getElementById('following-go-discover').addEventListener('click', () => switchView('discover'));
  document.getElementById('queue-go-radar').addEventListener('click', () => switchView('radar'));
  document.getElementById('library-go-radar').addEventListener('click', () => switchView('radar'));

  librarySortSelect.addEventListener('change', () => {
    state.preferences.librarySort = librarySortSelect.value;
    saveState();
    renderLibrary();
  });

  librarySearchInput.addEventListener('input', () => {
    libraryQuery = librarySearchInput.value;
    renderLibrary();
  });

  libraryTypeFilters.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      libraryFilter = chip.dataset.filter;
      libraryArtistFilter = 'all';
      libraryGenreFilter = 'all';
      renderLibrary();
    });
  });

  libraryArtistBackBtn.addEventListener('click', () => {
    if (libraryGenreFilter !== 'all') {
      libraryGenreFilter = 'all';
      libraryFilter = 'genres';
    } else {
      libraryArtistFilter = 'all';
      libraryFilter = 'artists';
    }
    renderLibrary();
  });
  document.getElementById('recs-go-setup').addEventListener('click', () => switchView('setup'));

  // Setup View Listeners
  let setupSearchTimer = null;
  setupSearchInput.addEventListener('input', () => {
    const val = setupSearchInput.value.trim();
    clearTimeout(setupSearchTimer);
    if (!val) {
      setupSearchResults = null;
      renderSetup();
      return;
    }
    setupSearchTimer = setTimeout(async () => {
      setupSearchResults = await window.MusicAPI.searchArtists(val);
      renderSetup();
    }, 350);
  });

  setupSkipBtn.addEventListener('click', () => {
    state.onboardingCompleted = true;
    saveState();
    switchView('discover');
  });

  setupFinishBtn.addEventListener('click', async () => {
    const selected = Array.from(setupSelectedMap.values());
    if (selected.length === 0) {
      showToast('Select at least 1 artist or click Skip for now');
      return;
    }
    for (const artist of selected) {
      if (!isFollowing(artist.id)) {
        state.followedArtists.push({
          id: String(artist.id),
          name: artist.name,
          genre: artist.genre || 'Music',
          coverUrl: artist.coverUrl || artist.releases?.[0]?.coverUrl || '',
          addedAt: Date.now()
        });
      }
    }
    state.onboardingCompleted = true;
    cachedRecommendations = null;
    saveState();
    switchView('radar');
    renderAll();
    refreshFollowedReleases(false);
  });

  // Charts Listeners
  chartsCountrySelect.addEventListener('change', () => {
    state.preferences.chartCountry = chartsCountrySelect.value;
    saveState();
    renderCharts();
  });

  chartsTypeFilters.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.preferences.chartType = chip.dataset.chartType;
      saveState();
      renderCharts();
    });
  });

  // Recommendations Listener
  refreshRecsBtn.addEventListener('click', () => {
    renderRecommendations(true);
  });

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
  radarTagSelect.addEventListener('change', () => {
    state.preferences.radarTag = radarTagSelect.value;
    saveState();
    renderRadar();
  });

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

  // Tag Modal Listeners
  tagModalCloseBtn.addEventListener('click', () => tagModal.classList.add('hidden'));
  tagModal.addEventListener('click', (e) => {
    if (e.target === tagModal) tagModal.classList.add('hidden');
  });
  tagModalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = tagModalInput.value.trim();
    if (!val || !activeTagArtistId) return;
    toggleArtistTag(activeTagArtistId, val);
    tagModalInput.value = '';
    renderTagModalPresets();
  });

  // Modal close
  modalCloseBtn.addEventListener('click', () => albumModal.classList.add('hidden'));
  albumModal.addEventListener('click', (e) => {
    if (e.target === albumModal) albumModal.classList.add('hidden');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      albumModal.classList.add('hidden');
      tagModal.classList.add('hidden');
      syncModal.classList.add('hidden');
    }
  });

  // Cloud Sync Modal Listeners
  syncOpenBtn.addEventListener('click', openSyncModal);
  syncModalCloseBtn.addEventListener('click', () => syncModal.classList.add('hidden'));
  syncModal.addEventListener('click', (e) => {
    if (e.target === syncModal) syncModal.classList.add('hidden');
  });
  syncAutoCheckbox.addEventListener('change', () => {
    readSyncInputs();
  });
  syncPullBtn.addEventListener('click', async () => {
    readSyncInputs();
    syncPullBtn.disabled = true;
    await pullFromGist(false);
    syncPullBtn.disabled = false;
  });
  syncPushBtn.addEventListener('click', async () => {
    readSyncInputs();
    syncPushBtn.disabled = true;
    await pushToGist(false);
    syncPushBtn.disabled = false;
  });
  syncClearBtn.addEventListener('click', () => {
    syncConfig = { gistId: '', token: '', autoSync: false, lastSyncedAt: '' };
    saveSyncConfig();
    syncGistIdInput.value = '';
    syncTokenInput.value = '';
    syncAutoCheckbox.checked = false;
    updateSyncStatusUi();
    showToast('Disconnected Cloud Sync');
  });

  // Audio bar close
  audioCloseBtn.addEventListener('click', () => {
    audioPlayer.pause();
    audioBar.classList.add('hidden');
  });

  // Export / Import
  exportBtn.addEventListener('click', () => {
    const payload = JSON.stringify(
      {
        followedArtists: state.followedArtists,
        listenLater: state.listenLater,
        listenedReleaseIds: state.listenedReleaseIds,
        favoriteReleaseIds: state.favoriteReleaseIds,
        albumReviews: state.albumReviews,
        exportedAt: new Date().toISOString()
      },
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

  const modeToggleBtn = document.getElementById('mode-toggle-btn');

  function applyTheme(themeName, colorMode) {
    const theme = themeName === 'light' ? 'violet' : themeName || 'violet';
    const mode = colorMode || (themeName === 'light' ? 'light' : state.preferences.colorMode || 'dark');

    if (theme === 'violet') {
      delete document.documentElement.dataset.accent;
    } else {
      document.documentElement.dataset.accent = theme;
    }

    if (mode === 'light') {
      document.documentElement.dataset.mode = 'light';
      modeToggleBtn.textContent = '☀️ Light';
    } else {
      delete document.documentElement.dataset.mode;
      modeToggleBtn.textContent = '🌙 Dark';
    }

    document.querySelectorAll('#theme-dots .theme-dot').forEach((dot) => {
      dot.classList.toggle('active', dot.dataset.theme === theme);
    });
  }

  modeToggleBtn.addEventListener('click', () => {
    const nextMode = state.preferences.colorMode === 'light' ? 'dark' : 'light';
    state.preferences.colorMode = nextMode;
    saveState();
    applyTheme(state.preferences.theme, nextMode);
  });

  document.querySelectorAll('#theme-dots .theme-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      state.preferences.theme = dot.dataset.theme;
      saveState();
      applyTheme(state.preferences.theme, state.preferences.colorMode);
    });
  });

  document.querySelectorAll('.layout-toggle .layout-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.preferences.releaseLayout = btn.dataset.layout;
      saveState();
      applyReleaseLayout();
    });
  });

  // Register Service Worker for PWA installability & offline shell
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // Initial Theme, Layout, Render & First-Time Setup Check
  applyTheme(state.preferences.theme, state.preferences.colorMode);
  applyReleaseLayout();
  if (syncConfig.autoSync && syncConfig.gistId && syncConfig.token) {
    pullFromGist(true);
  }
  if (!state.onboardingCompleted && state.followedArtists.length === 0) {
    switchView('setup');
    renderAll();
  } else {
    refreshFollowedReleases(true);
    renderAll();
  }
})();
