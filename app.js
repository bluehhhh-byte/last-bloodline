/**
 * 『콜드 리더』 — Reader Engine v3 · Orb & Constellation Edition
 *
 * Page model: state.pages = [cover, (chapter, content...)×8, credits]
 *   type: 'cover' | 'chapter' | 'content' | 'credits'
 *   Only 'content' pages carry a folio number (pageNo) and reading progress.
 *
 * Navigation: no persistent bars. One orb (progress ring) toggles the deck:
 *   constellation scrubber (drag = scrub, star = jump to chapter) + 4 actions.
 * Audiobook: pre-rendered neural voices, one set per gender (audio/{m|f}/ch{N}.mp3 + cues.json),
 *   paragraph-synced highlighting and page following. Web Speech is the fallback.
 */
(function () {
  'use strict';

  const STORAGE_KEY_SETTINGS = 'last_bloodline_settings_v1';
  const URL_PARAMS = new URLSearchParams(window.location.search);
  const RESTART_READING = URL_PARAMS.get('restart') === '1';
  // 서재 차례에서 장 제목을 누르면 ?ch=N 으로 들어온다
  const START_CHAPTER = parseInt(URL_PARAMS.get('ch') || '', 10) || 0;
  const libraryHref = () => { const a = document.querySelector('.drawer-library-link'); return (a && a.getAttribute('href')) || '/books/'; };
  const STORAGE_KEY_PROGRESS = 'last_bloodline_progress_v1';
  const STORAGE_KEY_BOOKMARKS = 'last_bloodline_bookmarks_v1';

  const FONT_MAP = {
    gowun: "'Gowun Batang', 'Noto Serif KR', serif",
    serif: "'Noto Serif KR', serif",
    myeongjo: "'Nanum Myeongjo', serif",
    sans: "'Pretendard', -apple-system, sans-serif"
  };

  const THEME_META_COLOR = { starlight: '#0b0c10', sepia: '#2e2520', paper: '#e6e8ee', dawn: '#2b2a3b' };

  const DECK_AUTOHIDE_MS = 5200;

  // Ending credits — 《콜드 리더》은 에필로그가 없다. 끝 페이지만.
  const CREDITS_CHAPTER_ID = 99;
  const AFTERWORD_PARAS = [];
  const AFTERWORD_SIGNATURE = '';

  // What inspired the story — listed after the afterword. 소설은 해설 영상, 영화는 예고편, 음악은 음원.
  const INSPIRATIONS = [
  {
    "kind": "음악",
    "by": "넬(NELL)",
    "title": "Part 2",
    "year": 2008,
    "url": "https://music.bugs.co.kr/track/1661822",
    "note": "이별 뒤 주저앉는 노래. 이미 첫째·둘째가 지워진 '두 번째 부분'에서 이름도 없이 깨어나 처음 의자를 넘기는 막내."
  },
  {
    "kind": "음악",
    "by": "넬(NELL)",
    "title": "Stay",
    "year": 2003,
    "url": "https://music.bugs.co.kr/track/466094",
    "note": "조금만 더 곁에 있어 달라고 붙드는 노래. 눈을 감은 채 소리만으로 둘을 읽는 소리, 그리고 그 의자를 지키는 막내."
  },
  {
    "kind": "음악",
    "by": "넬(NELL)",
    "title": "3인칭의 필요성",
    "year": 2015,
    "url": "https://music.bugs.co.kr/track/30078923",
    "note": "밖에서 봐야 보이는 둘의 모습에 관한 노래. 누구에게나 맞는 말로 막내를 읽는 노인과, 그 숨을 듣고 웃는 소리."
  },
  {
    "kind": "음악",
    "by": "넬(NELL)",
    "title": "기억을 걷는 시간",
    "year": 2008,
    "url": "https://music.bugs.co.kr/search/integrated?q=%EB%84%AC%20%EA%B8%B0%EC%96%B5%EC%9D%84%20%EA%B1%B7%EB%8A%94%20%EC%8B%9C%EA%B0%84",
    "note": "지난 기억 속을 혼자 걷는 노래. 막내에게 새어 나오는 남의 기억, 그리고 눈을 감은 채 손과 숨으로 서로를 확인하는 밤."
  },
  {
    "kind": "음악",
    "by": "넬(NELL)",
    "title": "멀어지다",
    "year": 2008,
    "url": "https://music.bugs.co.kr/track/1513052",
    "note": "서로 아프게 하며 멀어지는 두 사람의 노래. 마지막 과제 앞에서 갈라지는 막내와 소리."
  },
  {
    "kind": "음악",
    "by": "넬(NELL)",
    "title": "희망고문",
    "year": 2016,
    "url": "https://music.bugs.co.kr/search/integrated?q=%EB%84%AC%20%ED%9D%AC%EB%A7%9D%EA%B3%A0%EB%AC%B8",
    "note": "놓지 못하게 하는 희망이 곧 고문이 되는 노래. 쉬는 시간의 다정함이 모두 기록이었음을 알게 되는 막내."
  },
  {
    "kind": "음악",
    "by": "넬(NELL)",
    "title": "그리워하려고 해",
    "year": 2016,
    "url": "https://music.bugs.co.kr/track/30474556",
    "note": "아픈 기억을 지우지 않고 그리워하기로 하는 노래. 강태헌을 읽어 낸 막내가 기록에 없는 노래를 품고 흰빛으로 들어가는 끝."
  },
  {
    "kind": "연극",
    "by": "손턴 와일더",
    "title": "우리 읍내",
    "year": 1938,
    "url": "https://en.wikipedia.org/wiki/Our_Town",
    "note": "소품 없는 빈 무대에서 무대감독이 장소를 만들고, 죽은 이들이 의자에 앉아 산 사람들을 바라보는 연극. 의자 일곱과 조명만으로 서버실을 세우는 이 극의 무대 문법."
  },
  {
    "kind": "연극",
    "by": "조던 해리슨",
    "title": "마조리 프라임",
    "year": 2014,
    "url": "https://en.wikipedia.org/wiki/Marjorie_Prime",
    "note": "죽은 가족을 AI로 되살려, 먹여 준 기억으로 그 사람을 재현하는 연극. 진짜인지 끝내 확인해 주지 않는 조용하고 서늘한 정서."
  },
  {
    "kind": "연극",
    "by": "제니퍼 헤일리",
    "title": "더 네더",
    "year": 2013,
    "url": "https://en.wikipedia.org/wiki/The_Nether",
    "note": "가상 세계 속 존재를 사람으로 봐야 하는지 정면으로 묻는 수사극. 시스템이 후보들을 어떻게 다루는가라는 질문."
  },
  {
    "kind": "연극",
    "by": "카렐 차페크",
    "title": "R.U.R.",
    "year": 1920,
    "url": "https://en.wikipedia.org/wiki/R.U.R.",
    "note": "로봇이라는 말을 처음 만든 연극. 만들어진 존재가 자기 자리를 묻는 이야기의 원형."
  }
];

  // Signs and inscriptions quoted in the text → bold
  const SIGN_TEXTS = ['혈족.'];
  // 주요 인물은 이름 색을 달리한다 (나머지 등장인물은 기본색)
  const WHO_CLASS = {};
  function paraHtml(text) {
    if (/^\*[^*]+\*$/.test(text)) return `<em class="aside">${escapeHtml(text.slice(1, -1))}</em>`; // 3장 듀엣 독백
    let html = escapeHtml(text);
    for (const t of SIGN_TEXTS) if (text.includes(t)) html = html.replace(escapeHtml(t), `<strong class="sign">${escapeHtml(t)}</strong>`);
    // 시나리오 혼합체: 장면 머리(S#n.), INSERT/FLASHBACK 줄, '이름 : 대사'
    const sm = text.match(/^(\d+)경\./);
    if (sm) return `<span class="scene-head">${html}</span>` + (SCENE_IMAGES[sm[1]] ? `<img class="scene-img" src="${SCENE_IMAGES[sm[1]]}" alt="" width="1600" height="900" loading="lazy">` : '');
    if (/^\(.+\)$/.test(text)) return '<span class="stage-dir">' + html + '</span>';
    const lm = text.match(/^(기계음|화면|회상 몽타주|회상|다시 현재)(?: — | (?=\(S#))/);
    if (lm) return `<span class="sc-insert"><span class="sc-badge">${lm[1]}</span>${html.slice(escapeHtml(lm[0]).length)}</span>`;
    return html.replace(/^([^:<(]{1,24}?)(?: \(([^)]+)\))? : /, (m, who, tag) => `<span class="who${WHO_CLASS[who.trim()] ? ' who-' + WHO_CLASS[who.trim()] : ''}">${who}</span>` + (tag ? `<span class="who-tag">${tag}</span>` : ''));
  }

  // Line-art motif per chapter (64×64, stroke = currentColor)
  const CHAPTER_MOTIFS = {
    1: `<svg viewBox="0 0 64 64"><rect x="10" y="8" width="18" height="48" rx="1"/><rect x="36" y="8" width="18" height="48" rx="1"/><path d="M14 16h10M14 24h10M14 32h10M40 16h10M40 24h10M40 32h10"/><circle cx="19" cy="44" r="1.5" fill="currentColor" stroke="none"/><circle cx="45" cy="44" r="1.5" fill="currentColor" stroke="none"/></svg>`,
    2: `<svg viewBox="0 0 64 64"><path d="M8 8h48v48H8z"/><path d="M8 24h24v16H16v16M56 24H40v16h8v16" opacity=".8"/><path d="M24 8v8M40 8v8" opacity=".6"/></svg>`,
    3: `<svg viewBox="0 0 64 64"><path d="M20 56V14h24v42"/><path d="M32 56V14" opacity=".5"/><path d="M12 56h40"/><path d="M26 30l-8-8M38 30l8-8M32 28V16" opacity=".7"/></svg>`,
    4: `<svg viewBox="0 0 64 64"><rect x="8" y="8" width="48" height="48" rx="2"/><path d="M8 24h20M36 24h20M20 24v32M44 40h12" opacity=".6"/><circle cx="26" cy="40" r="3" fill="currentColor" stroke="none"/><circle cx="44" cy="16" r="3" fill="currentColor" stroke="none"/></svg>`,
    5: `<svg viewBox="0 0 64 64"><circle cx="32" cy="34" r="20"/><path d="M32 34V20M32 34l10 6"/><path d="M26 8h12M32 8v6"/></svg>`,
    6: `<svg viewBox="0 0 64 64"><rect x="22" y="24" width="20" height="32" rx="3"/><path d="M28 24v-8h10v4h6"/><path d="M50 12l4-2M50 18h5M50 24l4 2" opacity=".7"/></svg>`,
    7: `<svg viewBox="0 0 64 64"><path d="M20 56V12h24v44"/><path d="M12 56h40"/><path d="M24 16h16v40H24z" fill="currentColor" stroke="none" opacity=".25"/></svg>`,
    cover: `<svg viewBox="0 0 64 64"><rect x="8" y="10" width="48" height="44" rx="2"/><path d="M8 32h48M20 10v44M44 10v44" opacity=".6"/></svg>`,
    end: `<svg viewBox="0 0 64 64"><path d="M20 56V14h24v42"/><path d="M12 56h40"/><path d="M32 22v26" opacity=".6"/></svg>`
  };

  const MODE_ICONS = {
    flip: `<svg viewBox="0 0 24 24"><path d="M3 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3zM21 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8z"/></svg>`,
    scroll: `<svg viewBox="0 0 24 24"><path d="M6 4h12M6 9h12M6 14h9M12 18v-3M9.5 18.5L12 21l2.5-2.5"/></svg>`
  };

  const state = {
    theme: 'starlight',
    fontKey: 'gowun',
    fontSize: 17,
    lineHeight: 1.95,
    mode: 'flip', // 'flip' | 'scroll'
    pages: [],
    chapterStartPages: {},
    contentTotal: 1,
    currentPageIndex: 0,
    isFlipping: false,
    deckOpen: false,
    bookmarks: [],
    ttsStatus: 'stopped', // 'stopped' | 'playing' | 'paused'
    ttsRate: 1.0,
    ttsParaOffset: 0,
    ttsVoice: 'd', // 'd' = audio/d — 목소리는 하나만 둔다(시나리오: 해설+인물별, 소설: 해설 목소리)
    seasonFx: true
  };

  // Season per scene (S#) — 날씨·계절이 화면에 보이는 장면에만. 나머지는 효과 없음
  const SCENE_SEASON = {};

  // 장면 이미지: repo의 scenes/01.png … 61.png 를 올리면 자동 연결. 없는 파일은 조용히 건너뜀
  const SCENE_IMAGE_FILES = {"1": "01", "2": "02", "3": "03", "4": "04", "5": "05", "6": "06", "7": "07", "8": "08", "9": "09", "10": "10", "11": "11", "12": "12", "13": "13", "14": "14", "15": "15", "16": "16", "17": "17"};
  const SCENE_IMAGES = {};
  function probeSceneImages() {
    return Promise.all(Object.entries(SCENE_IMAGE_FILES).map(([sc, f]) => {
      const src = `scenes/${f}.jpg`;
      return fetch(src, { method: 'HEAD', cache: 'no-cache' }).then((r) => { if (r.ok) SCENE_IMAGES[sc] = src; }).catch(() => {});
    }));
  }

  // The scene showing at the end of a content page (so a new weather scene starts with its page)
  function sceneAt(page) {
    if (!page || page.type !== 'content') return 0;
    const ch = (window.NOVEL_DATA.chapters || [])[page.chapterId - 1];
    if (!ch) return 0;
    for (let i = Math.min(page.endParaIndex, ch.paragraphs.length - 1); i >= 0; i--) {
      const m = ch.paragraphs[i].match(/^(\d+)경\./);
      if (m) return Number(m[1]);
    }
    return 0;
  }

  function seasonFor(page) {
    return SCENE_SEASON[sceneAt(page)] || { key: 'none', density: 0 };
  }

  const $ = (id) => document.getElementById(id);

  // 두쪽 보기: PC처럼 넓고 마우스를 쓰는 화면에서만, 책넘김 모드일 때 왼쪽·오른쪽 두 쪽을 나란히 보인다
  const spreadMQ = window.matchMedia ? window.matchMedia('(min-width: 1000px) and (min-height: 560px) and (pointer: fine)') : null;
  const isSpread = () => state.mode === 'flip' && !!(spreadMQ && spreadMQ.matches);
  // 두쪽의 왼쪽 쪽 번호: 0(표지 단독), 그다음은 1–2, 3–4 … 식으로 짝을 맞춘다
  const spreadStart = (i) => (i <= 0 ? 0 : (i % 2 === 1 ? i : i - 1));

  const el = {
    html: document.documentElement,
    metaThemeColor: $('metaThemeColor'),
    starCanvas: $('starfieldCanvas'),
    bookViewport: $('bookViewport'),
    currentPage: $('currentPage'),
    spreadRight: $('spreadRight'),
    pageRibbon: $('pageRibbon'),
    flipLayer: $('flipLayer'),
    flipCard: $('flipCard'),
    flipFront: $('flipFront'),
    flipBack: $('flipBack'),
    measureBox: $('measureBox'),
    scrollViewport: $('scrollViewport'),
    scrollContent: $('scrollContent'),
    zonePrev: $('zonePrev'),
    zoneCenter: $('zoneCenter'),
    zoneNext: $('zoneNext'),
    orb: $('orb'),
    orbRing: $('orbRing'),
    deck: $('deck'),
    deckChapter: $('deckChapter'),
    deckPage: $('deckPage'),
    constellation: $('constellation'),
    constDone: $('constDone'),
    constNodes: $('constNodes'),
    constThumb: $('constThumb'),
    constTip: $('constTip'),
    btnOpenToc: $('btnOpenToc'),
    btnCloseToc: $('btnCloseToc'),
    tocDrawer: $('tocDrawer'),
    drawerBackdrop: $('drawerBackdrop'),
    drawerProgressLabel: $('drawerProgressLabel'),
    drawerProgressFill: $('drawerProgressFill'),
    tabBtnToc: $('tabBtnToc'),
    tabBtnBookmarks: $('tabBtnBookmarks'),
    tabPanelToc: $('tabPanelToc'),
    tabPanelBookmarks: $('tabPanelBookmarks'),
    tocList: $('tocList'),
    bookmarkList: $('bookmarkList'),
    bookmarkEmptyState: $('bookmarkEmptyState'),
    bookmarkCountBadge: $('bookmarkCountBadge'),
    btnBookmarkPage: $('btnBookmarkPage'),
    btnOpenSettings: $('btnOpenSettings'),
    btnCloseSettings: $('btnCloseSettings'),
    settingsPanel: $('settingsPanel'),
    fontSizeVal: $('fontSizeVal'),
    lineHeightVal: $('lineHeightVal'),
    btnFontDec: $('btnFontDec'),
    btnFontInc: $('btnFontInc'),
    btnLineDec: $('btnLineDec'),
    btnLineInc: $('btnLineInc'),
    btnToggleMode: $('btnToggleMode'),
    modeIcon: $('modeIcon'),
    modeText: $('modeText'),
    btnOpenTts: $('btnOpenTts'),
    audioCapsule: $('audioCapsule'),
    ttsWaveDot: $('ttsWaveDot'),
    ttsStatusText: $('ttsStatusText'),
    btnTtsPlayPause: $('btnTtsPlayPause'),
    ttsPlayIcon: $('ttsPlayIcon'),
    btnTtsStop: $('btnTtsStop'),
    btnTtsSpeed: $('btnTtsSpeed'),
    btnTtsClose: $('btnTtsClose'),
    ttsVoiceNote: $('ttsVoiceNote'),
    seasonCanvas: $('seasonCanvas'),
    seasonToggle: $('seasonToggle'),
    resumeToast: $('resumeToast'),
    resumeToastMsg: $('resumeToastMsg'),
    btnResumeYes: $('btnResumeYes'),
    btnResumeClose: $('btnResumeClose')
  };

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  // =========================================================================
  // 1. Settings & storage
  // =========================================================================
  function loadSavedSettings() {
    // 리더에서 테마를 고른 적이 없으면 서재의 종이/먹색(없으면 기기 설정)을 따른다
    try {
      const lib = localStorage.getItem('library_theme_v1');
      const light = lib ? lib === 'paper' : !(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
      if (light) state.theme = 'paper';
    } catch (e) {}
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (raw) {
        const p = JSON.parse(raw);
        if (p.theme && THEME_META_COLOR[p.theme]) state.theme = p.theme;
        if (p.fontKey && FONT_MAP[p.fontKey]) state.fontKey = p.fontKey;
        if (p.fontSize) state.fontSize = Math.min(26, Math.max(14, Number(p.fontSize)));
        if (p.lineHeight) state.lineHeight = Math.min(2.4, Math.max(1.5, Number(p.lineHeight)));
        if (p.mode === 'scroll' || p.mode === 'flip') state.mode = p.mode;
        // 예전에 고른 남성·여성은 더 이상 쓰지 않는다(ttsVoice는 항상 'd')
        state.ttsRate = state.ttsVoice === 'm' ? 1.3 : 1.0;
        if (typeof p.seasonFx === 'boolean') state.seasonFx = p.seasonFx;
      }
      const bmRaw = localStorage.getItem(STORAGE_KEY_BOOKMARKS);
      if (bmRaw) state.bookmarks = JSON.parse(bmRaw) || [];
    } catch (e) {
      console.warn('Settings load skipped:', e);
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify({
        theme: state.theme, fontKey: state.fontKey, fontSize: state.fontSize,
        lineHeight: state.lineHeight, mode: state.mode, ttsVoice: state.ttsVoice, seasonFx: state.seasonFx
      }));
    } catch (e) {}
  }

  function saveReadingProgress() {
    const page = state.pages[state.currentPageIndex];
    if (!page) return;
    if (page.type === 'credits') {
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_PROGRESS) || '{}');
        if (!saved.finishedAt) {
          saved.finishedAt = Date.now();
          localStorage.setItem(STORAGE_KEY_PROGRESS, JSON.stringify(saved));
        }
      } catch (e) {
        try { localStorage.setItem(STORAGE_KEY_PROGRESS, JSON.stringify({ finishedAt: Date.now(), updatedAt: Date.now() })); } catch (e2) {}
      }
      return;
    }
    if (page.type !== 'content') return;
    try {
      localStorage.setItem(STORAGE_KEY_PROGRESS, JSON.stringify({
        chapterId: page.chapterId, paraIndex: page.startParaIndex || 0, chapterTitle: page.chapterTitle,
        pageIndex: state.currentPageIndex, totalPages: state.pages.length, updatedAt: Date.now()
      }));
    } catch (e) {}
  }

  function applyVisualSettings() {
    el.html.setAttribute('data-theme', state.theme);
    if (el.metaThemeColor) el.metaThemeColor.setAttribute('content', THEME_META_COLOR[state.theme] || THEME_META_COLOR.starlight);
    el.html.style.setProperty('--font-reader', FONT_MAP[state.fontKey]);
    el.html.style.setProperty('--reader-font-size', state.fontSize + 'px');
    el.html.style.setProperty('--reader-line-height', String(state.lineHeight));
    el.fontSizeVal.textContent = state.fontSize + 'px';
    el.lineHeightVal.textContent = state.lineHeight.toFixed(2);
    document.querySelectorAll('[data-theme-select]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-theme-select') === state.theme));
    document.querySelectorAll('[data-font-select]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-font-select') === state.fontKey));
    document.querySelectorAll('[data-voice-select]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-voice-select') === state.ttsVoice));
    if (el.seasonToggle) el.seasonToggle.setAttribute('aria-checked', String(state.seasonFx));
    if (window.SeasonFX) { window.SeasonFX.setTheme(state.theme === 'starlight'); window.SeasonFX.setEnabled(state.seasonFx); }
  }

  // =========================================================================
  // 2. Page builders & pagination
  // =========================================================================
  function coverStarsSvg() {
    let seed = 7;
    const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    let out = '';
    for (let i = 0; i < 58; i++) {
      const x = (rnd() * 400).toFixed(1), y = (rnd() * 700).toFixed(1), r = (0.45 + rnd() * 1.25).toFixed(2);
      const cls = i % 3 === 0 ? ' t2' : i % 3 === 1 ? ' t3' : '';
      out += `<circle class="cover-star-bg${cls}" cx="${x}" cy="${y}" r="${r}"/>`;
    }
    return out;
  }

  function buildCoverPageObject() {
    return {
      type: 'cover', chapterId: 0, chapterTitle: '표지', startParaIndex: 0, endParaIndex: -1,
      html: `
        <div class="cover">
          <svg class="cover-sky-svg" viewBox="0 0 400 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <defs><linearGradient id="cvSky" x1="0" y1="0" x2="0" y2="1"><stop class="cv-sky-a" offset="0"/><stop class="cv-sky-b" offset="1"/></linearGradient></defs>
            <rect width="400" height="700" fill="url(#cvSky)"/>
            ${coverStarsSvg()}
          </svg>
          <div class="cover-frame-line" aria-hidden="true"></div>
          <span class="cover-genre">단편 희곡</span>
          <div class="cover-content">
            <div class="cover-head">
              <span class="cover-rule"></span>
              <h1 class="cover-title">콜드 리더</h1>
              <span class="cover-subtitle">Cold Reader</span>
            </div>
            <svg class="cover-pond-svg cover-scene-svg" viewBox="80 46 240 104" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
              <defs>
                <radialGradient id="cvGlow" cx="50%" cy="50%" r="50%"><stop class="cv-glow-a" offset="0"/><stop class="cv-glow-b" offset="1"/></radialGradient>
              </defs>
              <ellipse cx="240" cy="100" rx="130" ry="62" fill="url(#cvGlow)"/>
              <rect class="cover-ridge" x="96" y="52" width="40" height="76" rx="1.5"/>
              <line class="cover-pillar" x1="104" y1="64" x2="128" y2="64"/><line class="cover-pillar" x1="104" y1="78" x2="128" y2="78"/><line class="cover-pillar" x1="104" y1="92" x2="128" y2="92"/><line class="cover-pillar" x1="104" y1="106" x2="128" y2="106"/>
              <rect class="cover-ridge" x="146" y="60" width="34" height="68" rx="1.5"/>
              <line class="cover-pillar" x1="152" y1="72" x2="174" y2="72"/><line class="cover-pillar" x1="152" y1="86" x2="174" y2="86"/><line class="cover-pillar" x1="152" y1="100" x2="174" y2="100"/>
              <rect class="cover-pump" x="214" y="58" width="48" height="70" rx="1.5"/>
              <rect class="cover-canopy" x="226" y="64" width="24" height="64" rx="1"/>
              <g class="cover-person"><circle cx="196" cy="108" r="3"/><path d="M191.5 128 L192.4 114 Q196 110.6 199.6 114 L200.5 128 Z"/></g>
              <line class="cover-ground" x1="80" y1="128" x2="400" y2="128"/>
              <ellipse class="cover-puddle" cx="238" cy="136" rx="60" ry="5"/>
            </svg>
            <p class="cover-epigraph">
              <span class="epigraph-line">“무서우면</span>
              <span class="epigraph-line">무섭다고</span>
              <span class="epigraph-line">해도 돼.”</span>
            </p>
            <div class="cover-foot">
              <button type="button" class="btn-open-book" data-action="open-first-chapter">책 펼치기 →</button>
              <span class="cover-date-meta">2026년 12월. 초고.</span>
            </div>
          </div>
        </div>`
    };
  }

  function chapterHeadHtml(chapter) {
    const motif = CHAPTER_MOTIFS[chapter.id] || CHAPTER_MOTIFS.cover;
    const chars = chapter.paragraphs.reduce((n, p) => n + p.length, 0);
    const minutes = Math.max(1, Math.round(chars / 500)); // estimated reading time at 500 chars/min
    return `
      <div class="chapter-motif">${motif}</div>
      <span class="chapter-kicker">${escapeHtml(chapter.number)}</span>
      <h2 class="chapter-heading">${escapeHtml(chapter.subtitle)}</h2>
      <span class="chapter-rule"></span>
      <span class="chapter-paracount">약 ${minutes}분</span>`;
  }

  function buildChapterPageObject(chapter) {
    return {
      type: 'chapter', chapterId: chapter.id, chapterNumber: chapter.number, chapterSubtitle: chapter.subtitle,
      chapterTitle: chapter.fullTitle, startParaIndex: 0, endParaIndex: -1,
      html: `
        <div class="chapter-page">
          <span class="chapter-bignum" aria-hidden="true">${String(chapter.id).padStart(2, '0')}</span>
          <div class="chapter-page-inner">${chapterHeadHtml(chapter)}</div>
        </div>`
    };
  }

  const CREDITS_TOP_HTML = `
      <div class="credits-top">
                <div class="credits-star-wrap"><span class="credits-star"></span></div>
        <span class="chapter-kicker">콜드 리더</span>
        <h2 class="credits-title">입성</h2>
      </div>`;
  const creditsBottomHtml = (withButton) => `
      <div class="credits-bottom">
        <span class="credits-sign">콜드 리더 · 2026. 12. 5. (초고)</span>
        ${withButton ? '<button type="button" class="btn-open-book btn-back-cover" data-action="back-to-cover">처음으로 돌아가기</button>' : ''}
        <a class="btn-open-book btn-back-cover btn-to-library" href="${escapeHtml(libraryHref())}" data-action="back-to-library">서재로 돌아가기</a>
      </div>`;
  // Afterword blocks, each a paginatable item; the inspiration list is one block so it stays on a single page
  const AFTERWORD_ITEMS = AFTERWORD_PARAS.map((t) => t === '*' ? '<p class="novel-para credits-para credits-break">＊</p>' : `<p class="novel-para credits-para">${escapeHtml(t)}</p>`);
  const SIGNATURE_HTML = (AFTERWORD_SIGNATURE ? `<p class="novel-para credits-para credits-signature">${escapeHtml(AFTERWORD_SIGNATURE)}</p>` : '') + '<div class="credits-top credits-end-bottom"><span class="credits-end-mark">끝</span></div>';
  // One item per entry so a long list can run onto a second page; each entry may carry a one-line note
  const INSPIRATION_ITEMS = ['<p class="credits-ref-head">이 이야기에 영감을 준 것들</p>'].concat(
    INSPIRATIONS.map((r, i) => `<p class="credits-ref${r.note ? ' has-note' : ''}"><a href="${r.url}" target="_blank" rel="noopener"><span class="ref-no">${i + 1}.</span> <span class="ref-kind">(${r.kind})</span> ${escapeHtml(r.by)}, 〈${escapeHtml(r.title)}〉 ${r.year ? `<span class="ref-year">(${r.year})</span>` : ''}</a>${r.note ? `<span class="credits-ref-note">${escapeHtml(r.note)}</span>` : ''}</p>`));
  const INSPIRATIONS_HTML = '<div class="credits-refs">' + INSPIRATION_ITEMS.join('') + '</div>';
  const creditsItemHtml = (html) => html;

  // Each inspiration line stays on one line: shrink the font until it fits (phones are narrow)
  function fitRefLines(root) {
    root.querySelectorAll('.credits-ref').forEach((p) => {
      const link = p.querySelector('a') || p;
      let size = 13;
      p.style.fontSize = size + 'px';
      while (link.getBoundingClientRect().width > p.clientWidth && size > 9) { size -= 0.5; p.style.fontSize = size + 'px'; }
    });
  }

  const contentHeaderHtml = (title) => `<div class="page-header-strip"><span class="rh-left">콜드 리더</span><span class="rh-right">${escapeHtml(title)}</span></div>`;
  const contentFooterHtml = (pageNo) => `<div class="page-footer-strip"><span>${pageNo}</span></div>`;

  // Fill pages with as many paragraphs as fit. headHtml opens the first page; tailHtml must fit on the last
  // (falls to a new page with the final paragraph if it doesn't). Returns [{start, end, html}].
  function fillPages(measureBody, maxH, paras, renderPara, headHtml, tailHtml) {
    const out = [];
    let pIdx = 0;
    do {
      const start = pIdx, parts = [];
      measureBody.innerHTML = out.length ? '' : headHtml;
      while (pIdx < paras.length) {
        measureBody.insertAdjacentHTML('beforeend', renderPara(paras[pIdx], pIdx));
        if (measureBody.scrollHeight > maxH && parts.length) { measureBody.lastElementChild.remove(); break; }
        parts.push(measureBody.lastElementChild.outerHTML);
        pIdx++;
        if (measureBody.scrollHeight > maxH) break; // oversized single paragraph
      }
      if (pIdx < paras.length && parts.length > 1 && parts[parts.length - 1].includes('scene-head')) { parts.pop(); pIdx--; }
      out.push({ start, end: pIdx - 1, html: (out.length ? '' : headHtml) + parts.join('') });
    } while (pIdx < paras.length);
    if (tailHtml) {
      const last = out[out.length - 1];
      measureBody.innerHTML = last.html + tailHtml;
      if (measureBody.scrollHeight <= maxH) last.html += tailHtml;
      else {
        const movedPara = last.end > last.start ? renderPara(paras[last.end], last.end) : '';
        if (movedPara) { last.html = last.html.slice(0, last.html.lastIndexOf('<p')); last.end--; }
        out.push({ start: last.end + 1, end: last.end + (movedPara ? 1 : 0), html: movedPara + tailHtml });
      }
    }
    return out;
  }

  function paginateNovel() {
    const novel = window.NOVEL_DATA;
    if (!novel || !novel.chapters) return;

    el.bookViewport.classList.toggle('spread', isSpread());
    const rect = el.bookViewport.getBoundingClientRect();
    const pageW = rect.width ? (isSpread() ? rect.width / 2 : rect.width) : Math.min(560, window.innerWidth);
    el.measureBox.style.width = pageW + 'px';
    el.measureBox.style.height = (rect.height || window.innerHeight) + 'px';

    const pages = [buildCoverPageObject()];
    const chapterStartPages = {};
    let pageNo = 0;

    el.measureBox.innerHTML = `${contentHeaderHtml('제1장')}<div class="page-body-content" id="measureBody"></div>${contentFooterHtml(1)}`;
    const measureBody = document.getElementById('measureBody');
    const maxBodyHeight = measureBody.clientHeight;

    const renderNovelPara = (t) => `<p class="novel-para">${paraHtml(t)}</p>`;
    novel.chapters.forEach((chapter) => {
      chapterStartPages[chapter.id] = pages.length;
      pages.push(buildChapterPageObject(chapter));
      fillPages(measureBody, maxBodyHeight, chapter.paragraphs, renderNovelPara, '<div class="chapter-sink"></div>', '').forEach((pg) => {
        pageNo++;
        pages.push({
          type: 'content', chapterId: chapter.id, chapterNumber: chapter.number, chapterSubtitle: chapter.subtitle,
          chapterTitle: chapter.fullTitle, startParaIndex: pg.start, endParaIndex: pg.end, pageNo,
          snippet: (chapter.paragraphs[pg.start] || chapter.fullTitle).slice(0, 68),
          bodyInnerHtml: pg.html
        });
      });
    });

    // 작가의 말 — paginated like a chapter so every paragraph is reachable
    chapterStartPages[CREDITS_CHAPTER_ID] = pages.length;
    measureBody.classList.add('credits-page'); // measure with the credits typography, same as the rendered page
    const pushCredits = (pg, offset) => pages.push({
      type: 'credits', chapterId: CREDITS_CHAPTER_ID, chapterTitle: '끝', startParaIndex: pg.start + offset, endParaIndex: pg.end + offset,
      html: `${contentHeaderHtml('끝')}<div class="page-body-content credits-page">${pg.html}</div>${contentFooterHtml('')}`
    });
    // Signature is the tail: it never sits alone, the last paragraph moves with it if needed
    fillPages(measureBody, maxBodyHeight, AFTERWORD_ITEMS, creditsItemHtml, CREDITS_TOP_HTML, SIGNATURE_HTML).forEach((pg) => pushCredits(pg, 0));
    // Inspirations always open a fresh page, with the back-to-cover button beneath
    fillPages(measureBody, maxBodyHeight, INSPIRATION_ITEMS, creditsItemHtml, '', creditsBottomHtml(true)).forEach((pg) => pushCredits(pg, AFTERWORD_ITEMS.length));
    measureBody.classList.remove('credits-page');
    state.pages = pages;
    state.chapterStartPages = chapterStartPages;
    state.contentTotal = Math.max(1, pageNo);
  }

  function buildFullPageHtml(pageIndex) {
    const page = state.pages[pageIndex];
    if (!page) return '';
    if (page.type !== 'content') return page.html;
    return `${contentHeaderHtml(page.chapterTitle)}<div class="page-body-content">${page.bodyInnerHtml}</div>${contentFooterHtml(page.pageNo)}`;
  }

  function pageLabel(page) {
    if (!page) return '';
    if (page.type === 'cover') return '표지';
    if (page.type === 'credits') return '끝';
    if (page.type === 'chapter') return page.chapterNumber;
    return `${page.pageNo} / ${state.contentTotal}쪽`;
  }

  function readPercent(pageIndex) {
    const page = state.pages[pageIndex];
    if (!page) return 0;
    if (page.type === 'credits') return 100;
    if (page.type === 'content') return Math.round((page.pageNo / state.contentTotal) * 100);
    if (page.type === 'chapter') {
      const next = state.pages[pageIndex + 1];
      return next && next.pageNo ? Math.round(((next.pageNo - 1) / state.contentTotal) * 100) : 0;
    }
    return 0;
  }

  // =========================================================================
  // 3. Rendering & flip
  // =========================================================================
  let renderedHtml = '';
  let renderedRightHtml = '';
  function bindPageButtons(root) {
    const openBtn = root.querySelector('[data-action="open-first-chapter"]');
    if (openBtn) openBtn.addEventListener('click', (e) => { e.stopPropagation(); turnToPage(1, 'forward'); });
    const backBtn = root.querySelector('[data-action="back-to-cover"]');
    if (backBtn) backBtn.addEventListener('click', (e) => { e.stopPropagation(); turnToPage(0, 'backward'); });
  }

  // animate=false lands the page in its settled state (used when flipping back to a page already seen)
  function renderCurrentPage(animate = true) {
    const spread = isSpread();
    if (spread) state.currentPageIndex = spreadStart(state.currentPageIndex);
    const page = state.pages[state.currentPageIndex];
    if (!page) return;
    const rightPage = spread ? state.pages[state.currentPageIndex + 1] : null;
    const html = buildFullPageHtml(state.currentPageIndex);
    const rightHtml = rightPage ? buildFullPageHtml(state.currentPageIndex + 1) : '';
    if (html !== renderedHtml || rightHtml !== renderedRightHtml) { // same markup → leave the DOM alone so entrance animations run only once
      renderedHtml = html;
      renderedRightHtml = rightHtml;
      el.currentPage.innerHTML = html;
      el.currentPage.classList.toggle('no-enter', !animate);
      if (page.type === 'credits') fitRefLines(el.currentPage);
      bindPageButtons(el.currentPage);
      if (el.spreadRight) {
        el.spreadRight.innerHTML = rightHtml;
        el.spreadRight.classList.toggle('empty', !rightHtml);
        if (rightHtml) bindPageButtons(el.spreadRight);
      }
    }

    updateIndicators();
    saveReadingProgress();
  }

  // 두쪽 보기에서 지금 화면에 있는 문단들(왼쪽 → 오른쪽 순서)
  function pageParaNodes() {
    const left = Array.from(el.currentPage.querySelectorAll('p.novel-para'));
    const right = isSpread() && el.spreadRight ? Array.from(el.spreadRight.querySelectorAll('p.novel-para')) : [];
    return left.concat(right);
  }

  // 다음·이전으로 넘길 때 도착할 쪽 번호 (넘길 곳이 없으면 -1)
  function nextTarget() {
    const cur = state.currentPageIndex;
    const last = state.pages.length - 1;
    if (cur >= last) return -1;
    const t = isSpread() ? (cur === 0 ? 1 : Math.min(last, cur + 2)) : cur + 1;
    const landing = isSpread() ? spreadStart(t) : t;
    return landing > cur ? t : -1;
  }
  function prevTarget() {
    const cur = state.currentPageIndex;
    if (cur <= 0) return -1;
    return isSpread() ? (cur <= 1 ? 0 : cur - 2) : cur - 1;
  }

  function turnToPage(targetIndex, directionOverride, onCompleteCallback) {
    if (state.isFlipping) return;
    let clamped = Math.max(0, Math.min(state.pages.length - 1, targetIndex));
    if (isSpread()) clamped = spreadStart(clamped);
    if (clamped === state.currentPageIndex) { if (onCompleteCallback) onCompleteCallback(); return; }

    const direction = directionOverride || (clamped > state.currentPageIndex ? 'forward' : 'backward');
    const isManualTurnDuringTts = !onCompleteCallback && state.ttsStatus === 'playing';
    if (isManualTurnDuringTts) ttsHold();

    if (isSpread()) { // 두쪽은 넘김 애니메이션 없이 바로 펼친다
      state.currentPageIndex = clamped;
      renderCurrentPage(true);
      updateIndicators();
      saveReadingProgress();
      if (onCompleteCallback) onCompleteCallback();
      else if (isManualTurnDuringTts) ttsResumeOnCurrentPage();
      return;
    }

    const oldHtml = buildFullPageHtml(state.currentPageIndex);
    const newHtml = buildFullPageHtml(clamped);

    state.isFlipping = true;
    el.flipCard.classList.remove('anim-forward', 'anim-backward');
    el.flipLayer.classList.remove('hidden');

    if (direction === 'forward') {
      state.currentPageIndex = clamped;
      renderCurrentPage(); // new page animates in once, revealed under the lifting sheet
      el.flipFront.innerHTML = `<div class="book-page">${oldHtml}</div>`;
      el.flipBack.innerHTML = `<div class="book-page"></div>`;
      void el.flipCard.offsetWidth;
      el.flipCard.classList.add('anim-forward');
    } else {
      el.flipFront.innerHTML = `<div class="book-page">${newHtml}</div>`;
      el.flipBack.innerHTML = `<div class="book-page"></div>`;
      void el.flipCard.offsetWidth;
      el.flipCard.classList.add('anim-backward');
      state.currentPageIndex = clamped;
    }

    updateIndicators();
    saveReadingProgress();

    setTimeout(() => {
      renderCurrentPage(direction === 'forward'); // backward: the sheet already showed the page, land it settled
      el.flipLayer.classList.add('hidden');
      el.flipCard.classList.remove('anim-forward', 'anim-backward');
      state.isFlipping = false;
      if (onCompleteCallback) onCompleteCallback();
      else if (isManualTurnDuringTts) ttsResumeOnCurrentPage();
    }, 520);
  }

  const nextPage = () => { const t = nextTarget(); if (t >= 0) turnToPage(t, 'forward'); };
  const prevPage = () => { const t = prevTarget(); if (t >= 0) turnToPage(t, 'backward'); };

  // =========================================================================
  // 4. Scroll mode
  // =========================================================================
  function renderScrollModeContent() {
    const novel = window.NOVEL_DATA;
    if (!novel) return;
    const parts = novel.chapters.map((chap) => `
      <section class="scroll-chapter-block" id="scroll-chap-${chap.id}" data-chapter-id="${chap.id}">
        <div class="scroll-chapter-head">${chapterHeadHtml(chap)}</div>
        ${chap.paragraphs.map((p) => `<p>${paraHtml(p)}</p>`).join('')}
      </section>`);
    parts.push(`<section class="scroll-credits-block credits-page" id="scroll-credits" data-chapter-id="${CREDITS_CHAPTER_ID}">${CREDITS_TOP_HTML}${AFTERWORD_ITEMS.join('')}${SIGNATURE_HTML}${INSPIRATIONS_HTML}${creditsBottomHtml(false)}</section>`);
    el.scrollContent.innerHTML = parts.join('');
    fitRefLines(el.scrollContent);
  }

  function scrollMax() {
    return Math.max(1, el.scrollViewport.scrollHeight - el.scrollViewport.clientHeight);
  }

  // Chapter whose block is at the reading line (35% down the viewport)
  function scrollCurrentChapter() {
    const y = el.scrollViewport.scrollTop + el.scrollViewport.clientHeight * 0.35;
    let cur = null;
    el.scrollContent.querySelectorAll('[data-chapter-id]').forEach((sec) => {
      if (sec.offsetTop <= y) cur = sec;
    });
    return cur ? Number(cur.getAttribute('data-chapter-id')) : 0;
  }

  function scrollToChapter(chapterId) {
    const node = document.getElementById(chapterId === CREDITS_CHAPTER_ID ? 'scroll-credits' : `scroll-chap-${chapterId}`);
    if (node) el.scrollViewport.scrollTo({ top: node.offsetTop - 24, behavior: 'smooth' });
  }

  // First visible paragraph in scroll mode → { chapterId, paraIndex }
  function scrollAnchorParagraph() {
    const top = el.scrollViewport.getBoundingClientRect().top + 60;
    const sections = el.scrollContent.querySelectorAll('.scroll-chapter-block');
    for (const sec of sections) {
      const ps = sec.querySelectorAll('p');
      for (let i = 0; i < ps.length; i++) {
        if (ps[i].getBoundingClientRect().bottom > top) return { chapterId: Number(sec.getAttribute('data-chapter-id')), paraIndex: i };
      }
    }
    return { chapterId: 1, paraIndex: -1 };
  }

  function updateModeView() {
    if (state.mode === 'scroll') {
      el.bookViewport.style.display = 'none';
      el.scrollViewport.classList.remove('hidden');
      el.modeIcon.innerHTML = MODE_ICONS.scroll;
      el.modeText.textContent = '스크롤';
      if (!el.scrollContent.innerHTML.trim()) renderScrollModeContent();
      const cur = state.pages[state.currentPageIndex];
      if (cur && cur.chapterId > 0) {
        const node = document.getElementById(cur.chapterId === CREDITS_CHAPTER_ID ? 'scroll-credits' : `scroll-chap-${cur.chapterId}`);
        if (node) el.scrollViewport.scrollTop = node.offsetTop - 24;
      }
    } else {
      el.scrollViewport.classList.add('hidden');
      el.bookViewport.style.display = 'block';
      el.modeIcon.innerHTML = MODE_ICONS.flip;
      el.modeText.textContent = '책넘김';
      paginateNovel();
      renderCurrentPage();
    }
    buildConstellation();
    updateIndicators();
  }

  // =========================================================================
  // 5. Orb, deck & constellation
  // =========================================================================
  let deckHideTimer = null;

  function showDeck() {
    state.deckOpen = true;
    el.deck.classList.remove('hidden');
    el.orb.classList.add('open');
    updateIndicators();
    armDeckAutoHide();
  }

  function hideDeck() {
    state.deckOpen = false;
    el.deck.classList.add('hidden');
    el.orb.classList.remove('open');
    clearTimeout(deckHideTimer);
  }

  function toggleDeck() { state.deckOpen ? hideDeck() : showDeck(); }

  function armDeckAutoHide() {
    clearTimeout(deckHideTimer);
    if (state.deckOpen) deckHideTimer = setTimeout(hideDeck, DECK_AUTOHIDE_MS);
  }

  // Current position as 0..1 in the active mode
  function currentRatio() {
    if (state.mode === 'scroll') return clamp01(el.scrollViewport.scrollTop / scrollMax());
    return state.pages.length > 1 ? state.currentPageIndex / (state.pages.length - 1) : 0;
  }

  function currentPercent() {
    if (state.mode === 'scroll') return Math.round(currentRatio() * 100);
    return readPercent(state.currentPageIndex);
  }

  // Build star nodes for cover / 8 chapters / credits at their positions in the active mode
  function buildConstellation() {
    const novel = window.NOVEL_DATA;
    if (!novel) return;
    const nodes = [];
    const ratioFor = (chapterId) => {
      if (chapterId === 0) return 0;
      if (chapterId === CREDITS_CHAPTER_ID && state.mode === 'scroll') return 1;
      if (state.mode === 'scroll') {
        const sec = document.getElementById(`scroll-chap-${chapterId}`);
        return sec ? clamp01((sec.offsetTop - 24) / scrollMax()) : 0;
      }
      return (state.chapterStartPages[chapterId] || 1) / Math.max(1, state.pages.length - 1);
    };
    const add = (chapterId, label, ep) => {
      const r = ratioFor(chapterId);
      nodes.push(`<button type="button" class="const-node${ep ? ' ep' : ''}" data-chapter="${chapterId}" data-ratio="${r.toFixed(4)}" style="left:${(r * 100).toFixed(2)}%" title="${escapeHtml(label)}"><span class="const-label">${escapeHtml(label)}</span><i></i></button>`);
    };
    add(0, '표지', true);
    novel.chapters.forEach((c) => add(c.id, String(c.id), false));
    add(CREDITS_CHAPTER_ID, '끝', true);
    el.constNodes.innerHTML = nodes.join('');
    el.constNodes.querySelectorAll('.const-node').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        jumpToChapter(Number(btn.getAttribute('data-chapter')));
        armDeckAutoHide();
      });
    });
  }

  function jumpToChapter(chapterId) {
    if (state.mode === 'scroll') {
      if (chapterId === 0) el.scrollViewport.scrollTo({ top: 0, behavior: 'smooth' });
      else scrollToChapter(chapterId);
      return;
    }
    if (chapterId === 0) turnToPage(0);
    else turnToPage(state.chapterStartPages[chapterId] || 1);
  }

  // Label for an arbitrary ratio (scrub preview)
  function labelAtRatio(ratio) {
    if (state.mode === 'scroll') {
      let title = '표지';
      el.constNodes.querySelectorAll('.const-node').forEach((n) => {
        if (Number(n.getAttribute('data-ratio')) <= ratio + 0.0001) {
          const id = Number(n.getAttribute('data-chapter'));
          const chap = (window.NOVEL_DATA.chapters || []).find((c) => c.id === id);
          title = id === CREDITS_CHAPTER_ID ? '끝' : chap ? chap.fullTitle : '표지';
        }
      });
      return `${title} · ${Math.round(ratio * 100)}%`;
    }
    const idx = Math.round(ratio * (state.pages.length - 1));
    const page = state.pages[idx];
    return page ? `${page.chapterTitle} · ${pageLabel(page)}` : '';
  }

  function commitRatio(ratio) {
    if (state.mode === 'scroll') {
      el.scrollViewport.scrollTo({ top: ratio * scrollMax(), behavior: 'auto' });
    } else {
      turnToPage(Math.round(ratio * (state.pages.length - 1)));
    }
  }

  function setThumb(ratio) {
    const pct = (ratio * 100).toFixed(2) + '%';
    el.constThumb.style.left = `calc(8px + (100% - 16px) * ${ratio.toFixed(4)})`;
    el.constDone.style.width = `calc((100% - 16px) * ${ratio.toFixed(4)})`;
    el.constNodes.querySelectorAll('.const-node').forEach((n) => {
      const r = Number(n.getAttribute('data-ratio'));
      n.classList.toggle('done', r < ratio - 0.0005);
    });
    void pct;
  }

  function bindScrubber() {
    let dragging = false;

    const ratioFromEvent = (e) => {
      const rect = el.constNodes.getBoundingClientRect();
      return clamp01((e.clientX - rect.left) / Math.max(1, rect.width));
    };

    el.constellation.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.const-node')) return; // node handles its own click
      dragging = true;
      el.constellation.classList.add('dragging');
      el.constellation.setPointerCapture(e.pointerId);
      const r = ratioFromEvent(e);
      setThumb(r);
      el.constTip.textContent = labelAtRatio(r);
      clearTimeout(deckHideTimer);
    });

    el.constellation.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const r = ratioFromEvent(e);
      setThumb(r);
      el.constTip.textContent = labelAtRatio(r);
    });

    const finish = (e) => {
      if (!dragging) return;
      dragging = false;
      el.constellation.classList.remove('dragging');
      commitRatio(ratioFromEvent(e));
      armDeckAutoHide();
    };
    el.constellation.addEventListener('pointerup', finish);
    el.constellation.addEventListener('pointercancel', finish);
  }

  // Everything that reflects position: deck labels, constellation, orb ring, ribbon, TOC highlight
  function updateIndicators() {
    const page = state.pages[state.currentPageIndex];
    const ratio = currentRatio();
    const pct = currentPercent();

    el.orbRing.style.setProperty('--p', pct);
    setThumb(ratio);

    let chapterId;
    if (state.mode === 'scroll') {
      chapterId = scrollCurrentChapter();
      const chap = (window.NOVEL_DATA.chapters || []).find((c) => c.id === chapterId);
      el.deckChapter.textContent = chapterId === CREDITS_CHAPTER_ID ? '끝' : chap ? chap.fullTitle : '표지';
      el.deckPage.textContent = `${pct}% 읽음`;
    } else if (page) {
      chapterId = page.chapterId;
      el.deckChapter.textContent = page.chapterTitle;
      el.deckPage.textContent = page.type === 'content' ? `${pageLabel(page)} · ${pct}%` : pageLabel(page);
    }

    el.constNodes.querySelectorAll('.const-node').forEach((n) => {
      n.classList.toggle('current', Number(n.getAttribute('data-chapter')) === chapterId);
    });

    if (window.SeasonFX) {
      const s = seasonFor(state.mode === 'flip' ? page : null); // ponytail: scroll mode has no per-scene tracking, so no weather there
      window.SeasonFX.setSeason(s.key, s.density);
    }

    const isMarked = state.mode === 'flip' && isPageBookmarked(state.currentPageIndex);
    el.btnBookmarkPage.classList.toggle('active', isMarked);
    el.pageRibbon.classList.toggle('hidden', !isMarked);

    document.querySelectorAll('.toc-item').forEach((item) => {
      item.classList.toggle('active', Number(item.getAttribute('data-chapter-id')) === chapterId);
    });
    el.drawerProgressLabel.textContent = `${pct}% 읽음`;
    el.drawerProgressFill.style.width = pct + '%';
  }

  // =========================================================================
  // 6. TOC & bookmarks
  // =========================================================================
  function tocItemHtml({ chapterId, motif, num, title, right }) {
    return `
      <li class="toc-item" data-chapter-id="${chapterId}">
        <span class="toc-motif">${motif}</span>
        <div class="toc-item-left"><span class="toc-chap-num">${num}</span><span class="toc-chap-title">${escapeHtml(title)}</span><span class="toc-page-num">${right}</span></div>
      </li>`;
  }

  function renderTocList() {
    const novel = window.NOVEL_DATA;
    if (!novel) return;
    const items = [tocItemHtml({ chapterId: 0, motif: CHAPTER_MOTIFS.cover, num: 'COVER', title: '표지 — 콜드 리더', right: '표지' })];
    novel.chapters.forEach((chap) => {
      const firstContent = state.pages[(state.chapterStartPages[chap.id] || 0) + 1];
      items.push(tocItemHtml({
        chapterId: chap.id, motif: CHAPTER_MOTIFS[chap.id] || CHAPTER_MOTIFS.cover, num: chap.number, title: chap.subtitle,
        right: `${firstContent && firstContent.pageNo ? firstContent.pageNo : 1}쪽`
      }));
    });
    items.push(tocItemHtml({ chapterId: CREDITS_CHAPTER_ID, motif: CHAPTER_MOTIFS.end, num: 'EPILOGUE', title: '끝', right: '끝' }));
    el.tocList.innerHTML = items.join('');
    el.tocList.querySelectorAll('.toc-item').forEach((li) => {
      li.addEventListener('click', () => {
        closeOverlays();
        jumpToChapter(Number(li.getAttribute('data-chapter-id')));
      });
    });
  }

  function isPageBookmarked(pageIndex) {
    const page = state.pages[pageIndex];
    if (!page || page.type !== 'content') return false;
    return state.bookmarks.some((b) => b.chapterId === page.chapterId && b.paraIndex >= page.startParaIndex && b.paraIndex <= page.endParaIndex);
  }

  function toggleCurrentPageBookmark() {
    if (state.mode === 'scroll') return;
    const page = state.pages[state.currentPageIndex];
    if (!page || page.type !== 'content') return;
    const existing = state.bookmarks.findIndex((b) => b.chapterId === page.chapterId && b.paraIndex >= page.startParaIndex && b.paraIndex <= page.endParaIndex);
    if (existing >= 0) state.bookmarks.splice(existing, 1);
    else state.bookmarks.unshift({ chapterId: page.chapterId, paraIndex: page.startParaIndex, chapterTitle: page.chapterTitle, snippet: page.snippet, savedAt: new Date().toLocaleDateString('ko-KR') });
    try { localStorage.setItem(STORAGE_KEY_BOOKMARKS, JSON.stringify(state.bookmarks)); } catch (e) {}
    renderBookmarkList();
    updateIndicators();
  }

  function findPageForParagraph(chapterId, paraIndex) {
    for (let i = 1; i < state.pages.length; i++) {
      const p = state.pages[i];
      if (p.type !== 'content' && p.type !== 'credits') continue;
      if (p.chapterId === chapterId && paraIndex >= p.startParaIndex && paraIndex <= p.endParaIndex) return i;
    }
    return state.chapterStartPages[chapterId] || 1;
  }

  function renderBookmarkList() {
    el.bookmarkCountBadge.textContent = String(state.bookmarks.length);
    if (state.bookmarks.length === 0) {
      el.bookmarkList.innerHTML = '';
      el.bookmarkEmptyState.classList.remove('hidden');
      return;
    }
    el.bookmarkEmptyState.classList.add('hidden');
    el.bookmarkList.innerHTML = state.bookmarks.map((bm, i) => {
      const pageIdx = findPageForParagraph(bm.chapterId, bm.paraIndex);
      const folio = (state.pages[pageIdx] && state.pages[pageIdx].pageNo) || '';
      return `
        <li class="bookmark-item" data-bm-index="${i}" data-target-page="${pageIdx}">
          <div class="bookmark-item-top"><span>${escapeHtml(bm.chapterTitle)}</span><span>${folio ? folio + '쪽 · ' : ''}${bm.savedAt}</span></div>
          <p class="bookmark-snippet">${escapeHtml(bm.snippet)}…</p>
        </li>`;
    }).join('');
    el.bookmarkList.querySelectorAll('.bookmark-item').forEach((li) => {
      li.addEventListener('click', () => {
        closeOverlays();
        if (state.mode === 'scroll') { state.mode = 'flip'; saveSettings(); updateModeView(); }
        turnToPage(Number(li.getAttribute('data-target-page')));
      });
    });
  }

  // =========================================================================
  // 7. Audiobook (pre-rendered neural voice) with Web Speech fallback
  // =========================================================================
  const audiobook = { available: false, cues: null, audio: new Audio(), chapterId: 0, paraIndex: -1, ticking: false };
  audiobook.audio.preload = 'metadata'; // 장 파일 전체를 미리 받지 않고 재생할 때 받는다

  async function initAudiobook() {
    audiobook.available = false;
    audiobook.cues = null;
    try {
      const res = await fetch(`audio/${state.ttsVoice}/cues.json`, { cache: 'no-cache' });
      if (!res.ok) return;
      const cues = await res.json();
      if (!cues || !cues.chapters) return;
      // ponytail: audio built from an older text → paragraph cues misalign; use Web Speech until rebuilt
      const stale = (window.NOVEL_DATA.chapters || []).some((c) => ((cues.chapters[String(c.id)] || {}).starts || []).length !== c.paragraphs.length);
      if (stale) { if (el.ttsVoiceNote) el.ttsVoiceNote.textContent = '본문이 고쳐져 내장 오디오북을 다시 만드는 중입니다. 그동안은 브라우저 음성으로 낭독합니다.'; return; }
      audiobook.cues = cues;
      audiobook.available = true;
    } catch (e) {
      /* offline or audio not built: Web Speech fallback stays active */
    }
    if (!audiobook.available && !audiobook.cues && el.ttsVoiceNote && !/다시 만드는 중/.test(el.ttsVoiceNote.textContent)) {
      el.ttsVoiceNote.textContent = '내장 오디오북을 불러오지 못해 브라우저 음성으로 낭독합니다. 선택한 성별에 가장 가까운 한국어 음성을 씁니다.';
    }
  }

  // Switch voice set; a running audiobook resumes at the same paragraph in the new voice
  async function setTtsVoice(key) {
    if (key === state.ttsVoice) return;
    state.ttsVoice = key;
    state.ttsRate = key === 'm' ? 1.3 : 1.0;
    saveSettings();
    applyVisualSettings();
    const resume = audiobook.available && state.ttsStatus === 'playing' ? { c: audiobook.chapterId, p: audiobook.paraIndex } : null;
    if (resume) audiobook.audio.pause();
    audiobook.chapterId = 0;
    await initAudiobook();
    if (resume && audiobook.available) abPlay(resume.c, resume.p);
    else if (!audiobook.available && state.ttsStatus === 'playing') speakCurrentParagraph();
    updateTtsUi();
  }

  const chapterById = (id) => (window.NOVEL_DATA.chapters || []).find((c) => c.id === id);

  function abCue(chapterId) {
    return audiobook.cues && audiobook.cues.chapters[String(chapterId)];
  }

  function abPlay(chapterId, paraIndex) {
    const cue = abCue(chapterId);
    if (!cue) { ttsFinish(); return; }
    const a = audiobook.audio;
    const t = paraIndex < 0 ? 0 : (cue.starts[Math.min(paraIndex, cue.starts.length - 1)] || 0);
    // cues가 바뀌면(다시 녹음) 주소도 바뀌어 옛 음성 캐시를 쓰지 않는다
    const src = `audio/${state.ttsVoice}/ch${chapterId}.mp3?v=${cue.starts.length}-${Math.round((cue.starts[cue.starts.length - 1] || 0) * 1000)}`;
    const needLoad = audiobook.chapterId !== chapterId || !a.src || !a.src.endsWith(src);
    audiobook.chapterId = chapterId;
    audiobook.paraIndex = paraIndex;
    state.ttsStatus = 'playing';
    a.playbackRate = state.ttsRate;

    const seek = () => { try { a.currentTime = t; } catch (e) {} };
    const go = () => {
      seek();
      a.play().catch(() => {});
      // Some servers/browsers drop a seek issued at loadedmetadata; verify once playback actually starts
      if (t > 0.5) {
        a.addEventListener('playing', () => {
          if (audiobook.chapterId === chapterId && audiobook.paraIndex === paraIndex && Math.abs(a.currentTime - t) > 0.5) seek();
        }, { once: true });
      }
    };
    if (needLoad) {
      a.src = src;
      a.addEventListener('loadedmetadata', go, { once: true });
      a.load();
    } else {
      go();
    }
    highlightAudioParagraph(chapterId, paraIndex);
    updateTtsUi();
    if (!audiobook.ticking) { audiobook.ticking = true; requestAnimationFrame(abTick); }
  }

  function abTick() {
    if (!audiobook.available || state.ttsStatus !== 'playing') { audiobook.ticking = false; return; }
    const a = audiobook.audio;
    const cue = abCue(audiobook.chapterId);
    if (cue && !a.paused && !a.seeking) {
      const t = a.currentTime;
      let i = audiobook.paraIndex;
      while (i + 1 < cue.starts.length && t >= cue.starts[i + 1] - 0.015) i++;
      if (i !== audiobook.paraIndex) {
        // No pause/resume here: the rendered audio already holds ~1s of silence at each boundary,
        // and a pause/play cycle clips the first words after it (Bluetooth sinks drop up to a second).
        audiobook.paraIndex = i;
        highlightAudioParagraph(audiobook.chapterId, i);
        updateTtsUi();
      }
    }
    requestAnimationFrame(abTick);
  }

  audiobook.audio.addEventListener('ended', () => {
    if (state.ttsStatus !== 'playing') return;
    const next = audiobook.chapterId + 1;
    if (!abCue(next)) { ttsFinish(); return; }
    if (state.mode === 'flip') {
      turnToPage(state.chapterStartPages[next] || state.currentPageIndex + 1, 'forward', () => abPlay(next, -1));
    } else {
      scrollToChapter(next);
      abPlay(next, -1);
    }
  });

  audiobook.audio.addEventListener('error', () => {
    if (state.ttsStatus !== 'playing') return;
    audiobook.available = false; // fall back to Web Speech from here on
    el.ttsStatusText.textContent = '오디오를 불러오지 못해 브라우저 음성으로 전환';
    state.ttsStatus = 'stopped';
    setTimeout(ttsStartFromCurrentPage, 600);
  });

  function clearTtsHighlight() {
    document.querySelectorAll('.tts-reading-active').forEach((n) => n.classList.remove('tts-reading-active'));
  }

  // Highlight paragraph i of chapter; follows the reading across pages / scroll
  function highlightAudioParagraph(chapterId, i) {
    clearTtsHighlight();
    if (i < 0) return; // chapter title segment
    if (state.mode === 'scroll') {
      const sec = document.getElementById(`scroll-chap-${chapterId}`);
      const p = sec && sec.querySelectorAll('p')[i];
      if (!p) return;
      p.classList.add('tts-reading-active');
      const vr = el.scrollViewport.getBoundingClientRect();
      const pr = p.getBoundingClientRect();
      if (pr.top < vr.top + 90 || pr.bottom > vr.bottom - 160) p.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    const idx = findPageForParagraph(chapterId, i);
    const apply = () => {
      const page = state.pages[state.currentPageIndex];
      if (!page || page.type !== 'content') return;
      const node = pageParaNodes()[i - page.startParaIndex];
      if (node) node.classList.add('tts-reading-active');
    };
    if (idx === state.currentPageIndex) apply();
    else if (state.isFlipping) setTimeout(() => highlightAudioParagraph(chapterId, i), 560);
    else turnToPage(idx, idx > state.currentPageIndex ? 'forward' : 'backward', apply);
  }

  // ---- Web Speech fallback ----
  const synth = window.speechSynthesis || null;
  let cachedVoice = null; // { key: 'm'|'f', voice }
  let currentUtterance = null;
  const MALE_KEYWORDS = ['injoon', '인준', 'hyunsu', '현수', 'bongjin', '봉진', 'gookmin', '국민', 'male', '남성', '민수', '태민'];
  const NEURAL_RE = /natural|online|neural|premium|enhanced|wavenet|studio/i;

  function getKoreanVoices() {
    if (!synth) return [];
    return (synth.getVoices() || []).filter((v) => /^ko/i.test(v.lang || '') || /한국어|korean/i.test(v.name || ''));
  }
  const isLikelyMaleVoice = (v) => !!v && MALE_KEYWORDS.some((kw) => v.name.toLowerCase().includes(kw));
  // Prefer voices matching the chosen gender, then neural/online quality
  function scoreVoice(v) {
    const n = v.name.toLowerCase();
    const genderMatch = isLikelyMaleVoice(v) === (state.ttsVoice === 'm' || state.ttsVoice === 'd');
    return (genderMatch ? 100 : 0) + (NEURAL_RE.test(n) ? 50 : 0) + (n.includes('google') ? 20 : 0) + (v.localService === false ? 10 : 0);
  }
  function resolveTtsVoice() {
    if (!cachedVoice || cachedVoice.key !== state.ttsVoice) {
      const ko = getKoreanVoices();
      cachedVoice = { key: state.ttsVoice, voice: ko.length ? ko.slice().sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] : null };
    }
    return cachedVoice.voice;
  }
  if (synth && typeof synth.onvoiceschanged !== 'undefined') {
    synth.onvoiceschanged = () => { cachedVoice = null; };
  }

  function cancelSpeechInternal() {
    currentUtterance = null;
    if (synth) { synth.cancel(); if (synth.paused) synth.resume(); }
  }

  // Split long text into ≤150-char sentence chunks: Chrome silently stops long utterances (~15 s) on network voices
  function chunkSentences(text) {
    const parts = text.match(/[^.!?。…”]+[.!?。…”]*\s*/g) || [text];
    const chunks = [];
    let cur = '';
    for (const p of parts) {
      if ((cur + p).length > 150 && cur) { chunks.push(cur.trim()); cur = p; } else cur += p;
    }
    if (cur.trim()) chunks.push(cur.trim());
    return chunks;
  }

  function speakText(text, onDone) {
    cancelSpeechInternal();
    const chunks = chunkSentences(text.replace(/\*/g, '').replace(/^\d+경\.\s*/, '').replace(/^[^:]{1,24}? : /, ''));
    let k = 0;
    const speakNext = () => {
      if (k >= chunks.length) { onDone(); return; }
      const utter = new SpeechSynthesisUtterance(chunks[k++]);
      utter.lang = 'ko-KR';
      const voice = resolveTtsVoice();
      if (voice) utter.voice = voice;
      // Male set reads low and slow; if only a female system voice exists for 'm', drop pitch to approximate
      utter.pitch = state.ttsVoice === 'm' ? (isLikelyMaleVoice(voice) ? 0.85 : 0.72) : 0.95;
      utter.rate = state.ttsRate * (state.ttsVoice === 'm' ? 0.85 : 0.92);
      const finish = () => { if (currentUtterance !== utter || state.ttsStatus !== 'playing') return; speakNext(); };
      utter.onend = finish;
      utter.onerror = (ev) => { if (currentUtterance !== utter) return; if (ev.error === 'interrupted' || ev.error === 'canceled') return; finish(); };
      currentUtterance = utter;
      // Chrome drops a speak() issued synchronously after cancel(); yield one tick
      setTimeout(() => { if (currentUtterance === utter) synth.speak(utter); }, 40);
    };
    speakNext();
  }

  function ttsAdvancePage() {
    clearTtsHighlight();
    const t = nextTarget();
    if (t >= 0) {
      state.ttsParaOffset = 0;
      turnToPage(t, 'forward', () => { if (state.ttsStatus === 'playing') speakCurrentParagraph(); });
    } else {
      ttsFinish();
    }
  }

  function speakCurrentParagraph() {
    if (!synth) { el.ttsStatusText.textContent = '이 브라우저는 음성 낭독을 지원하지 않습니다'; return; }
    if (state.mode === 'scroll') { state.mode = 'flip'; saveSettings(); updateModeView(); }
    const page = state.pages[state.currentPageIndex];
    if (!page) return;
    if (page.type === 'cover') { state.ttsStatus = 'playing'; state.ttsParaOffset = 0; updateTtsUi(); ttsAdvancePage(); return; }
    if (page.type === 'credits') { ttsFinish(); return; }
    if (page.type === 'chapter') { state.ttsStatus = 'playing'; updateTtsUi(); speakText(`${page.chapterNumber}. ${page.chapterSubtitle}.`, ttsAdvancePage); return; }

    const paraNodes = pageParaNodes();
    if (state.ttsParaOffset >= paraNodes.length) { ttsAdvancePage(); return; }
    const text = (paraNodes[state.ttsParaOffset].textContent || '').trim();
    if (!text) { state.ttsParaOffset++; speakCurrentParagraph(); return; }
    clearTtsHighlight();
    paraNodes[state.ttsParaOffset].classList.add('tts-reading-active');
    state.ttsStatus = 'playing';
    updateTtsUi();
    speakText(text, () => { state.ttsParaOffset++; speakCurrentParagraph(); });
  }

  // ---- Unified TTS controls ----
  function ttsOpenCapsule() {
    el.audioCapsule.classList.remove('hidden');
    el.scrollContent.classList.add('tts-open');
  }

  function ttsStartFromCurrentPage() {
    ttsOpenCapsule();
    if (audiobook.available) {
      if (state.mode === 'scroll') {
        const { chapterId, paraIndex } = scrollAnchorParagraph();
        abPlay(chapterId, paraIndex);
        return;
      }
      const page = state.pages[state.currentPageIndex];
      if (!page || page.type === 'cover') { turnToPage(1, 'forward', () => abPlay(1, -1)); state.ttsStatus = 'playing'; updateTtsUi(); return; }
      if (page.type === 'chapter') { abPlay(page.chapterId, -1); return; }
      if (page.type === 'credits') { ttsFinish(); return; }
      abPlay(page.chapterId, page.startParaIndex);
      return;
    }
    state.ttsStatus = 'playing';
    state.ttsParaOffset = 0;
    speakCurrentParagraph();
  }

  function ttsPause() {
    state.ttsStatus = 'paused';
    if (audiobook.available) audiobook.audio.pause();
    else if (synth && synth.speaking) synth.pause();
    updateTtsUi();
  }

  function ttsResume() {
    state.ttsStatus = 'playing';
    if (audiobook.available) {
      const a = audiobook.audio;
      try { a.currentTime = Math.max(0, a.currentTime - 0.8); } catch (e) {} // back up a little so nothing is lost on resume
      a.play().catch(() => {});
      if (!audiobook.ticking) { audiobook.ticking = true; requestAnimationFrame(abTick); }
    } else if (synth && synth.paused) {
      synth.resume();
    } else {
      speakCurrentParagraph();
    }
    updateTtsUi();
  }

  function ttsTogglePlay() {
    if (state.ttsStatus === 'playing') ttsPause();
    else if (state.ttsStatus === 'paused') ttsResume();
    else ttsStartFromCurrentPage();
  }

  // Silence without changing status (used while a manual page turn is in flight)
  function ttsHold() {
    if (audiobook.available) audiobook.audio.pause();
    else cancelSpeechInternal();
  }

  function ttsResumeOnCurrentPage() {
    if (state.ttsStatus !== 'playing') return;
    if (audiobook.available) {
      const page = state.pages[state.currentPageIndex];
      if (!page || page.type === 'cover') { abPlay(1, -1); return; }
      if (page.type === 'chapter') { abPlay(page.chapterId, -1); return; }
      if (page.type === 'credits') { ttsFinish(); return; }
      abPlay(page.chapterId, page.startParaIndex);
    } else {
      state.ttsParaOffset = 0;
      speakCurrentParagraph();
    }
  }

  function ttsStop() {
    state.ttsStatus = 'stopped';
    if (audiobook.available) { audiobook.audio.pause(); audiobook.paraIndex = -1; }
    cancelSpeechInternal();
    state.ttsParaOffset = 0;
    clearTtsHighlight();
    updateTtsUi();
  }

  function ttsFinish() {
    ttsStop();
    el.ttsStatusText.textContent = '완독 완료';
  }

  function ttsClose() {
    ttsStop();
    el.audioCapsule.classList.add('hidden');
    el.scrollContent.classList.remove('tts-open');
  }

  function ttsSetRate(rate) {
    state.ttsRate = rate;
    if (audiobook.available) audiobook.audio.playbackRate = rate;
    else if (state.ttsStatus === 'playing') speakCurrentParagraph();
    updateTtsUi();
  }

  function cycleTtsSpeed() {
    const speeds = [0.9, 1.0, 1.1, 1.25, 1.3];
    const idx = speeds.findIndex((s) => Math.abs(s - state.ttsRate) < 0.03);
    ttsSetRate(speeds[(idx + 1) % speeds.length]);
  }

  // Tap-to-read: paragraph `offset` on the current flip page
  function ttsFromPageParagraph(offset) {
    if (state.isFlipping) return;
    const page = state.pages[state.currentPageIndex];
    if (!page || page.type !== 'content') return;
    ttsOpenCapsule();
    if (audiobook.available) { abPlay(page.chapterId, page.startParaIndex + offset); return; }
    cancelSpeechInternal();
    state.ttsParaOffset = Math.max(0, offset);
    state.ttsStatus = 'playing';
    speakCurrentParagraph();
  }

  function paragraphUnderPointer(e) {
    if (el.audioCapsule.classList.contains('hidden')) return null;
    if (typeof e.clientX !== 'number') return null;
    const page = state.pages[state.currentPageIndex];
    if (!page || page.type !== 'content') return null;
    const stack = document.elementsFromPoint(e.clientX, e.clientY) || [];
    return stack.find((n) => n.matches && n.matches('#currentPage p.novel-para, #spreadRight p.novel-para')) || null;
  }

  function updateTtsUi() {
    const isPlaying = state.ttsStatus === 'playing';
    const isPaused = state.ttsStatus === 'paused';
    el.btnOpenTts.classList.toggle('active', isPlaying || isPaused);
    el.ttsWaveDot.classList.toggle('speaking', isPlaying);
    el.orb.classList.toggle('playing', isPlaying);
    el.ttsPlayIcon.textContent = isPlaying ? '⏸' : '▶';
    const rateLabel = String(Math.round(state.ttsRate * 100) / 100);
    el.btnTtsSpeed.textContent = (rateLabel.includes('.') ? rateLabel : rateLabel + '.0') + '×';

    let chapLabel = '';
    if (audiobook.available && audiobook.chapterId) {
      const c = chapterById(audiobook.chapterId);
      chapLabel = c ? c.number : '';
    } else {
      const page = state.pages[state.currentPageIndex];
      chapLabel = (page && page.chapterNumber) || '';
    }
    const voiceTag = audiobook.available ? ' · 드라마' : '';
    if (isPlaying) el.ttsStatusText.textContent = `${chapLabel} 낭독 중${voiceTag}`;
    else if (isPaused) el.ttsStatusText.textContent = `일시정지 · ${chapLabel}`;
    else el.ttsStatusText.textContent = '문단을 탭하면 그곳부터 읽어요';
  }

  // =========================================================================
  // 8. Starfield
  // =========================================================================
  function initStarfield() {
    const canvas = el.starCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let stars = [];
    let shoot = null;

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const count = Math.floor((canvas.width * canvas.height) / 13000);
      stars = Array.from({ length: Math.min(110, Math.max(30, count)) }, () => ({
        x: Math.random() * canvas.width, y: Math.random() * canvas.height,
        r: Math.random() * 1.4 + 0.35, phase: Math.random() * Math.PI * 2, speed: Math.random() * 0.016 + 0.004
      }));
    }
    resize();
    window.addEventListener('resize', resize);

    function draw() {
      if (state.theme === 'starlight') {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (const s of stars) {
          s.phase += s.speed;
          const alpha = 0.22 + 0.55 * Math.sin(s.phase);
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(216, 181, 106, ${Math.max(0.06, alpha)})`;
          ctx.fill();
        }
        if (!shoot && Math.random() < 0.0014) {
          shoot = { x: canvas.width * (0.3 + Math.random() * 0.65), y: canvas.height * Math.random() * 0.4, vx: -4.2, vy: 2.6, life: 1, len: 110 };
        }
        if (shoot) {
          const tx = shoot.x + shoot.len * 0.85, ty = shoot.y - shoot.len * 0.53;
          const grad = ctx.createLinearGradient(shoot.x, shoot.y, tx, ty);
          grad.addColorStop(0, `rgba(242, 220, 163, ${0.9 * shoot.life})`);
          grad.addColorStop(1, 'rgba(242, 220, 163, 0)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(shoot.x, shoot.y); ctx.lineTo(tx, ty); ctx.stroke();
          shoot.x += shoot.vx; shoot.y += shoot.vy; shoot.life -= 0.018;
          if (shoot.life <= 0) shoot = null;
        }
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // =========================================================================
  // 9. Events
  // =========================================================================
  // 목차 창의 제목은 한 줄: 글자 크기를 줄여 들어가게 하고, 그래도 넘치면 말줄임(...)
  function fitTocTitles() {
    document.querySelectorAll('#tocList .toc-chap-title').forEach((t) => {
      t.style.fontSize = '';
      t.title = t.textContent.trim();
      let size = parseFloat(getComputedStyle(t).fontSize);
      const floor = Math.min(size, 11);
      while (t.scrollWidth > t.clientWidth + 0.5 && size > floor) { size -= 0.5; t.style.fontSize = size + 'px'; }
    });
  }
  let overlayReturnFocus = null;
  function openOverlay(panel, focusEl) {
    overlayReturnFocus = document.activeElement;
    panel.classList.remove('hidden');
    el.drawerBackdrop.classList.remove('hidden');
    setTimeout(() => (focusEl || panel).focus(), 30);
  }
  function trapOverlayFocus(e) {
    if (e.key !== 'Tab') return;
    const panel = [el.settingsPanel, el.tocDrawer].find((p) => !p.classList.contains('hidden'));
    if (!panel) return;
    const items = Array.from(panel.querySelectorAll('button, a[href], input, [tabindex]:not([tabindex="-1"])')).filter((n) => n.offsetParent !== null && !n.closest('.hidden'));
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (!panel.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function closeOverlays() {
    const wasOpen = !el.tocDrawer.classList.contains('hidden') || !el.settingsPanel.classList.contains('hidden');
    el.tocDrawer.classList.add('hidden');
    el.settingsPanel.classList.add('hidden');
    el.drawerBackdrop.classList.add('hidden');
    if (wasOpen) {
      // 여는 버튼은 덱과 함께 숨으므로, 보이지 않으면 덱을 여는 별 버튼으로 돌려보낸다
      const back = overlayReturnFocus && overlayReturnFocus.offsetParent !== null && !overlayReturnFocus.closest('.hidden') ? overlayReturnFocus : document.getElementById('orb');
      if (back && back.focus) back.focus();
      overlayReturnFocus = null;
    }
  }

  function checkSavedProgressToast() {
    if (RESTART_READING) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY_PROGRESS);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || !saved.chapterId) return;
      const targetPage = findPageForParagraph(saved.chapterId, saved.paraIndex || 0);
      const target = state.pages[targetPage];
      if (target && target.type === 'content' && target.pageNo > 1) {
        el.resumeToastMsg.textContent = `${saved.chapterTitle} · ${target.pageNo}쪽부터`;
        el.resumeToast.classList.remove('hidden');
        el.btnResumeYes.onclick = () => { el.resumeToast.classList.add('hidden'); turnToPage(targetPage, 'forward'); };
        el.btnResumeClose.onclick = () => el.resumeToast.classList.add('hidden');
        setTimeout(() => el.resumeToast.classList.add('hidden'), 8000);
      }
    } catch (e) {}
  }

  function preservePositionAndRepaginate() {
    const cur = state.pages[state.currentPageIndex];
    const type = cur ? cur.type : 'cover';
    const chapId = cur ? cur.chapterId : 0;
    const paraIdx = cur ? cur.startParaIndex : 0;
    paginateNovel();
    renderTocList();
    renderBookmarkList();
    if (type === 'cover') state.currentPageIndex = 0;
    else if (type === 'chapter') state.currentPageIndex = state.chapterStartPages[chapId] || 1;
    else state.currentPageIndex = findPageForParagraph(chapId, paraIdx);
    renderCurrentPage();
    buildConstellation();
    updateIndicators();
  }

  function bindEvents() {
    // Page zones — while the audiobook capsule is open, tapping a paragraph reads from there
    const zoneClick = (fallback) => (e) => {
      // The zone overlay sits above the page, so cover/credits buttons underneath get the tap forwarded
      const btn = (document.elementsFromPoint(e.clientX, e.clientY) || []).find((n) => n.matches && n.matches('#currentPage [data-action], #currentPage a[href], #spreadRight [data-action], #spreadRight a[href]'));
      if (btn) { btn.click(); return; }
      const para = paragraphUnderPointer(e);
      if (para) {
        ttsFromPageParagraph(pageParaNodes().indexOf(para));
        return;
      }
      fallback();
    };
    el.zonePrev.addEventListener('click', zoneClick(prevPage));
    el.zoneNext.addEventListener('click', zoneClick(nextPage));
    el.zoneCenter.addEventListener('click', zoneClick(toggleDeck));

    // Scroll mode: paragraphs are directly tappable while the capsule is open
    el.scrollContent.addEventListener('click', (e) => {
      const p = e.target.closest('.scroll-chapter-block p');
      if (!p) { if (!e.target.closest('button, a')) toggleDeck(); return; }
      if (el.audioCapsule.classList.contains('hidden')) { toggleDeck(); return; }
      const sec = p.closest('.scroll-chapter-block');
      const idx = Array.from(sec.querySelectorAll('p')).indexOf(p);
      if (audiobook.available) abPlay(Number(sec.getAttribute('data-chapter-id')), idx);
    });

    // Swipe
    let tx = 0, ty = 0;
    el.bookViewport.addEventListener('touchstart', (e) => { if (e.touches.length === 1) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; } }, { passive: true });
    el.bookViewport.addEventListener('touchend', (e) => {
      if (e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) { if (dx < 0) nextPage(); else prevPage(); }
    }, { passive: true });

    // Orb & deck
    el.orb.addEventListener('click', toggleDeck);
    el.deck.addEventListener('pointerdown', armDeckAutoHide);
    bindScrubber();

    // Scroll sync → orb ring, deck labels, thumb
    let scrollRaf = 0;
    el.scrollViewport.addEventListener('scroll', () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; updateIndicators(); });
    }, { passive: true });

    // Keyboard
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeOverlays(); hideDeck(); return; }
      trapOverlayFocus(e);
      if (state.mode !== 'flip') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); nextPage(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prevPage(); }
    });

    // TOC drawer
    el.btnOpenToc.addEventListener('click', () => {
      renderTocList(); renderBookmarkList(); updateIndicators();
      hideDeck();
      el.settingsPanel.classList.add('hidden');
      openOverlay(el.tocDrawer, el.btnCloseToc);
      fitTocTitles();
    });
    el.btnCloseToc.addEventListener('click', closeOverlays);
    el.drawerBackdrop.addEventListener('click', closeOverlays);
    el.tabBtnToc.addEventListener('click', () => {
      el.tabBtnToc.classList.add('active'); el.tabBtnBookmarks.classList.remove('active');
      el.tabPanelToc.classList.remove('hidden'); el.tabPanelBookmarks.classList.add('hidden');
    });
    el.tabBtnBookmarks.addEventListener('click', () => {
      el.tabBtnBookmarks.classList.add('active'); el.tabBtnToc.classList.remove('active');
      el.tabPanelBookmarks.classList.remove('hidden'); el.tabPanelToc.classList.add('hidden');
    });

    el.btnBookmarkPage.addEventListener('click', () => { toggleCurrentPageBookmark(); armDeckAutoHide(); });

    // Settings
    el.btnOpenSettings.addEventListener('click', () => {
      hideDeck();
      el.tocDrawer.classList.add('hidden');
      openOverlay(el.settingsPanel, el.btnCloseSettings);
    });
    el.btnCloseSettings.addEventListener('click', closeOverlays);

    if (el.seasonToggle) {
      el.seasonToggle.addEventListener('click', () => {
        state.seasonFx = !state.seasonFx;
        applyVisualSettings();
        saveSettings();
      });
    }

    document.querySelectorAll('[data-theme-select]').forEach((btn) => btn.addEventListener('click', () => {
      state.theme = btn.getAttribute('data-theme-select'); applyVisualSettings(); saveSettings();
    }));
    document.querySelectorAll('[data-font-select]').forEach((btn) => btn.addEventListener('click', () => {
      state.fontKey = btn.getAttribute('data-font-select'); applyVisualSettings(); saveSettings();
      if (state.mode === 'flip') preservePositionAndRepaginate(); else buildConstellation();
    }));
    const stepSetting = (apply) => () => {
      apply(); applyVisualSettings(); saveSettings();
      if (state.mode === 'flip') preservePositionAndRepaginate(); else { buildConstellation(); updateIndicators(); }
    };
    el.btnFontDec.addEventListener('click', stepSetting(() => { if (state.fontSize > 14) state.fontSize -= 1; }));
    el.btnFontInc.addEventListener('click', stepSetting(() => { if (state.fontSize < 26) state.fontSize += 1; }));
    el.btnLineDec.addEventListener('click', stepSetting(() => { if (state.lineHeight > 1.55) state.lineHeight = Number((state.lineHeight - 0.1).toFixed(2)); }));
    el.btnLineInc.addEventListener('click', stepSetting(() => { if (state.lineHeight < 2.35) state.lineHeight = Number((state.lineHeight + 0.1).toFixed(2)); }));

    // Mode toggle
    el.btnToggleMode.addEventListener('click', () => {
      state.mode = state.mode === 'flip' ? 'scroll' : 'flip';
      saveSettings();
      updateModeView();
      armDeckAutoHide();
    });

    // Audiobook
    el.btnOpenTts.addEventListener('click', () => {
      hideDeck();
      if (el.audioCapsule.classList.contains('hidden')) ttsStartFromCurrentPage();
      else ttsTogglePlay();
    });
    el.btnTtsPlayPause.addEventListener('click', ttsTogglePlay);
    el.btnTtsStop.addEventListener('click', ttsStop);
    el.btnTtsSpeed.addEventListener('click', cycleTtsSpeed);
    el.btnTtsClose.addEventListener('click', ttsClose);
    document.querySelectorAll('[data-voice-select]').forEach((btn) => btn.addEventListener('click', () => setTtsVoice(btn.getAttribute('data-voice-select'))));

    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="back-to-library"]')) saveReadingProgress();
    });
    window.addEventListener('beforeunload', () => { cancelSpeechInternal(); });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (state.mode === 'flip') preservePositionAndRepaginate(); else { buildConstellation(); updateIndicators(); }
      }, 220);
    });
  }

  // =========================================================================
  // 10. Init
  // =========================================================================
  function init() {
    if (RESTART_READING) {
      const url = new URL(window.location.href);
      url.searchParams.delete('restart');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    }
    loadSavedSettings();
    if (window.SeasonFX && el.seasonCanvas) window.SeasonFX.init(el.seasonCanvas, document.getElementById('bookStage'));
    applyVisualSettings();
    el.modeIcon.innerHTML = MODE_ICONS.flip;
    initStarfield();
    paginateNovel();
    renderTocList();
    renderBookmarkList();
    renderCurrentPage();
    buildConstellation();
    if (state.mode === 'scroll') updateModeView();
    updateIndicators();
    bindEvents();
    initAudiobook();
    if (START_CHAPTER && state.chapterStartPages[START_CHAPTER] !== undefined) {
      if (state.mode === 'scroll') scrollToChapter(START_CHAPTER);
      else { state.currentPageIndex = state.chapterStartPages[START_CHAPTER]; renderCurrentPage(false); updateIndicators(); }
      const url = new URL(window.location.href);
      url.searchParams.delete('ch');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    } else checkSavedProgressToast();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { if (state.mode === 'flip') preservePositionAndRepaginate(); });
    }
    probeSceneImages().then(() => {
      if (!Object.keys(SCENE_IMAGES).length) return;
      if (state.mode === 'flip') preservePositionAndRepaginate();
      else if (el.scrollContent.innerHTML.trim()) { const y = el.scrollViewport.scrollTop; renderScrollModeContent(); el.scrollViewport.scrollTop = y; }
    });
  }

  // Debug/test handle (read-only use)
  window.__reader = { state, audiobook };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
