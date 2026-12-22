/* Minik Takip — Akıllı Beslenme ve Bez Takibi (PWA) */
(() => {
  'use strict';

  const STORAGE_KEY = 'minik_takip_data_v1';
  const SETTINGS_KEY = 'minik_takip_settings_v1';
  const SYNC_INTERVAL_MS = 20000;

  const DEFAULT_SETTINGS = {
    nightStart: '00:00',
    dayStart: '09:00',
    shortcutEnabled: false,
    shortcutName: 'BeslenmeAlarmi',
    babyName: '',
    familyCode: '',
    onboardingSkipped: false,
    supabaseUrl: 'https://xnlsrtypuizedcrtnqvi.supabase.co',
    supabaseKey: 'sb_publishable_tBndg5OdcsXLEIfz821Fsg_wvFyQW8b'
  };

  const DEFAULT_DATA = {
    events: [], // { id, type, timestamp, intervalHours?, note?, deleted? }
    state: {
      nextAlarmAt: null,
      alarmCancelled: false,
      lastFeedAt: null,
      lastIntervalHours: null,
      lastReason: '',
      updatedAt: null
    }
  };

  let settings = loadSettings();
  let data = loadData();
  let selectedDateKey = toLocalDateKey(new Date());
  let lastDeletedEvent = null;
  let toastTimer = null;
  let syncTimer = null;

  // --- DOM ---
  const el = {
    brandTitle: document.getElementById('brandTitle'),
    heroCard: document.getElementById('heroCard'),
    modeBadge: document.getElementById('modeBadge'),
    override2hBtn: document.getElementById('override2hBtn'),
    override3hBtn: document.getElementById('override3hBtn'),
    heroLabel: document.getElementById('heroLabel'),
    nextAlarmTime: document.getElementById('nextAlarmTime'),
    countdownText: document.getElementById('countdownText'),
    progressFill: document.getElementById('progressFill'),
    lastFeedInfo: document.getElementById('lastFeedInfo'),
    ruleNote: document.getElementById('ruleNote'),
    feedNowBtn: document.getElementById('feedNowBtn'),
    editTimeBtn: document.getElementById('editTimeBtn'),
    snoozeBtn: document.getElementById('snoozeBtn'),
    syncAlarmBanner: document.getElementById('syncAlarmBanner'),
    alarmBannerText: document.getElementById('alarmBannerText'),
    alarmQuickBtn: document.getElementById('alarmQuickBtn'),

    prevDayBtn: document.getElementById('prevDayBtn'),
    nextDayBtn: document.getElementById('nextDayBtn'),
    selectedDateLabel: document.getElementById('selectedDateLabel'),
    selectedDateSub: document.getElementById('selectedDateSub'),
    statFeeds: document.getElementById('statFeeds'),
    statPee: document.getElementById('statPee'),
    statPoop: document.getElementById('statPoop'),
    statTotalDiapers: document.getElementById('statTotalDiapers'),
    logCountLabel: document.getElementById('logCountLabel'),
    timelineList: document.getElementById('timelineList'),

    syncStatusBtn: document.getElementById('syncStatusBtn'),
    syncIndicator: document.getElementById('syncIndicator'),
    syncText: document.getElementById('syncText'),

    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toastMessage'),
    toastUndoBtn: document.getElementById('toastUndoBtn'),

    timeModal: document.getElementById('timeModal'),
    manualDateTimeInput: document.getElementById('manualDateTimeInput'),
    manualPreview: document.getElementById('manualPreview'),
    cancelTimeModalBtn: document.getElementById('cancelTimeModalBtn'),
    saveTimeModalBtn: document.getElementById('saveTimeModalBtn'),

    snoozeModal: document.getElementById('snoozeModal'),
    cancelAlarmBtn: document.getElementById('cancelAlarmBtn'),
    closeSnoozeModalBtn: document.getElementById('closeSnoozeModalBtn'),

    settingsBtn: document.getElementById('settingsBtn'),
    settingsModal: document.getElementById('settingsModal'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    shortcutEnabledToggle: document.getElementById('shortcutEnabledToggle'),
    shortcutNameInput: document.getElementById('shortcutNameInput'),
    testShortcutBtn: document.getElementById('testShortcutBtn'),
    nightStartInput: document.getElementById('nightStartInput'),
    dayStartInput: document.getElementById('dayStartInput'),
    familyCodeInput: document.getElementById('familyCodeInput'),
    supabaseUrlInput: document.getElementById('supabaseUrlInput'),
    supabaseKeyInput: document.getElementById('supabaseKeyInput'),
    saveSettingsBtn: document.getElementById('saveSettingsBtn'),
    syncNowBtn: document.getElementById('syncNowBtn'),
    exportDataBtn: document.getElementById('exportDataBtn'),
    clearDataBtn: document.getElementById('clearDataBtn'),
    switchFamilyBtn: document.getElementById('switchFamilyBtn'),

    onboardingModal: document.getElementById('onboardingModal'),
    tabCreateBtn: document.getElementById('tabCreateBtn'),
    tabJoinBtn: document.getElementById('tabJoinBtn'),
    createFamilyForm: document.getElementById('createFamilyForm'),
    joinFamilyForm: document.getElementById('joinFamilyForm'),
    createBabyName: document.getElementById('createBabyName'),
    createFamilyCode: document.getElementById('createFamilyCode'),
    createFamilyPin: document.getElementById('createFamilyPin'),
    createError: document.getElementById('createError'),
    createFamilySubmitBtn: document.getElementById('createFamilySubmitBtn'),
    joinFamilyCode: document.getElementById('joinFamilyCode'),
    joinFamilyPin: document.getElementById('joinFamilyPin'),
    joinError: document.getElementById('joinError'),
    joinFamilySubmitBtn: document.getElementById('joinFamilySubmitBtn'),
    skipOnboardingBtn: document.getElementById('skipOnboardingBtn')
  };

  // --- Persistence ---
  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettingsToStorage() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_DATA);
      const parsed = JSON.parse(raw);
      return {
        events: Array.isArray(parsed.events) ? parsed.events : [],
        state: { ...DEFAULT_DATA.state, ...(parsed.state || {}) }
      };
    } catch {
      return structuredClone(DEFAULT_DATA);
    }
  }

  function saveDataToStorage() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  // --- Date & Time Helpers ---
  function parseTimeToMinutes(hhmm) {
    const [h, m] = (hhmm || '00:00').split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  }

  function minutesOfDay(date) {
    return date.getHours() * 60 + date.getMinutes();
  }

  function isInNightWindow(date, nightStartStr = settings.nightStart, dayStartStr = settings.dayStart) {
    const t = minutesOfDay(date);
    const nightStart = parseTimeToMinutes(nightStartStr);
    const dayStart = parseTimeToMinutes(dayStartStr);
    if (nightStart === dayStart) return false;
    if (nightStart < dayStart) {
      // Example: 00:00 to 09:00
      return t >= nightStart && t < dayStart;
    }
    // Example: 23:00 to 09:00 (wraps midnight)
    return t >= nightStart || t < dayStart;
  }

  /**
   * Sleep-aware scheduling algorithm:
   * - Night window (00:00 - 09:00): +3 hours
   * - Day window (09:00 - 00:00): +2 hours
   *   EXCEPT if +2 hours lands inside the night window (past 00:00),
   *   protect sleep by switching straight to +3 hours.
   */
  function computeNextSchedule(feedDate, forcedHours = null) {
    if (forcedHours === 2 || forcedHours === 3) {
      const next = new Date(feedDate.getTime() + forcedHours * 3600000);
      return {
        hours: forcedHours,
        nextAlarmAt: next,
        mode: forcedHours === 3 ? 'night' : 'day',
        reason: `Elle +${forcedHours} saat seçildi`
      };
    }

    const inNightNow = isInNightWindow(feedDate);
    if (inNightNow) {
      const next = new Date(feedDate.getTime() + 3 * 3600000);
      return {
        hours: 3,
        nextAlarmAt: next,
        mode: 'night',
        reason: `Gece aralığı (${settings.nightStart}–${settings.dayStart}) → +3 saat`
      };
    }

    const plus2 = new Date(feedDate.getTime() + 2 * 3600000);
    if (isInNightWindow(plus2)) {
      const plus3 = new Date(feedDate.getTime() + 3 * 3600000);
      return {
        hours: 3,
        nextAlarmAt: plus3,
        mode: 'transition',
        reason: `00:00 sonrasına geçtiği için uyku dostu +3 saat`
      };
    }

    return {
      hours: 2,
      nextAlarmAt: plus2,
      mode: 'day',
      reason: `Gündüz aralığı (${settings.dayStart}–${settings.nightStart}) → +2 saat`
    };
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatHHMM(date) {
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }

  function toLocalDateKey(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function toDateTimeLocalValue(date) {
    return `${toLocalDateKey(date)}T${formatHHMM(date)}`;
  }

  function formatTurkishDate(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const todayKey = toLocalDateKey(new Date());
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = toLocalDateKey(yesterday);

    const formatted = dt.toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      weekday: 'short'
    });

    if (dateKey === todayKey) return { title: 'Bugün', sub: formatted };
    if (dateKey === yesterdayKey) return { title: 'Dün', sub: formatted };
    return { title: formatted, sub: `${y}` };
  }

  function formatRemaining(ms) {
    const absMin = Math.floor(Math.abs(ms) / 60000);
    const h = Math.floor(absMin / 60);
    const m = absMin % 60;
    if (h > 0 && m > 0) return `${h} sa ${m} dk`;
    if (h > 0) return `${h} saat`;
    return `${m} dk`;
  }

  function generateId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  // --- Core Actions ---
  function recordFeed(feedDate = new Date(), forcedHours = null, note = '') {
    const schedule = computeNextSchedule(feedDate, forcedHours);
    const event = {
      id: generateId(),
      type: 'feed',
      timestamp: feedDate.toISOString(),
      intervalHours: schedule.hours,
      note: note || schedule.reason,
      deleted: false
    };

    data.events.push(event);
    recalculateStateFromEvents(schedule.hours, schedule.reason, event.id);
    saveDataToStorage();
    renderAll();

    const timeStr = formatHHMM(schedule.nextAlarmAt);
    showToast(`Beslenme kaydedildi · Alarm ${timeStr}`, false);
    pushSyncIfEnabled([event]);

    if (settings.shortcutEnabled) {
      triggerShortcut(timeStr);
    }
  }

  function overrideCurrentInterval(hours) {
    const latestFeed = getLatestFeedEvent();
    if (!latestFeed) {
      // No feed yet: start from now with forced hours
      recordFeed(new Date(), hours);
      return;
    }

    const feedDate = new Date(latestFeed.timestamp);
    const schedule = computeNextSchedule(feedDate, hours);
    latestFeed.intervalHours = hours;
    latestFeed.note = schedule.reason;

    data.state = {
      nextAlarmAt: schedule.nextAlarmAt.toISOString(),
      alarmCancelled: false,
      lastFeedAt: latestFeed.timestamp,
      lastIntervalHours: hours,
      lastReason: schedule.reason,
      updatedAt: new Date().toISOString()
    };

    saveDataToStorage();
    renderAll();
    const timeStr = formatHHMM(schedule.nextAlarmAt);
    showToast(`Aralık +${hours} sa yapıldı · Alarm ${timeStr}`, false);
    pushSyncIfEnabled([latestFeed]);

    if (settings.shortcutEnabled) {
      triggerShortcut(timeStr);
    }
  }

  function recordDiaper(type) {
    const event = {
      id: generateId(),
      type, // diaper_pee | diaper_poop | diaper_both
      timestamp: new Date().toISOString(),
      deleted: false
    };
    data.events.push(event);
    saveDataToStorage();
    renderAll();

    const labels = {
      diaper_pee: 'Çiş kaydedildi',
      diaper_poop: 'Kaka kaydedildi',
      diaper_both: 'İkisi bir (tek bez) kaydedildi'
    };
    showToast(labels[type], true);
    lastDeletedEvent = { id: event.id, isUndoAdd: true };
    pushSyncIfEnabled([event]);
  }

  function deleteEvent(eventId) {
    const ev = data.events.find((e) => e.id === eventId && !e.deleted);
    if (!ev) return;
    ev.deleted = true;
    lastDeletedEvent = { id: ev.id, isUndoAdd: false };

    if (ev.type === 'feed') {
      recalculateStateFromEvents();
    }
    saveDataToStorage();
    renderAll();
    showToast('Kayıt silindi', true);
    pushSyncIfEnabled([ev]);
  }

  function handleUndo() {
    if (!lastDeletedEvent) return;
    const ev = data.events.find((e) => e.id === lastDeletedEvent.id);
    if (!ev) return;

    if (lastDeletedEvent.isUndoAdd) {
      ev.deleted = true;
      showToast('Son ekleme geri alındı', false);
    } else {
      ev.deleted = false;
      if (ev.type === 'feed') recalculateStateFromEvents();
      showToast('Kayıt geri getirildi', false);
    }
    lastDeletedEvent = null;
    saveDataToStorage();
    renderAll();
    pushSyncIfEnabled([ev]);
  }

  function snoozeAlarm(minutes) {
    const baseTime = data.state.nextAlarmAt ? Math.max(Date.now(), new Date(data.state.nextAlarmAt).getTime()) : Date.now();
    const next = new Date(baseTime + minutes * 60000);
    data.state.nextAlarmAt = next.toISOString();
    data.state.alarmCancelled = false;
    data.state.lastReason = `Alarm +${minutes} dk ertelendi`;
    data.state.updatedAt = new Date().toISOString();

    saveDataToStorage();
    renderAll();
    const timeStr = formatHHMM(next);
    showToast(`Alarm ${timeStr}'e ertelendi`, false);
    pushSyncIfEnabled([]);

    if (settings.shortcutEnabled) {
      triggerShortcut(timeStr);
    }
  }

  function cancelAlarm() {
    data.state.alarmCancelled = true;
    data.state.nextAlarmAt = null;
    data.state.lastReason = 'Alarm iptal edildi';
    data.state.updatedAt = new Date().toISOString();

    saveDataToStorage();
    renderAll();
    showToast('Aktif alarm iptal edildi', false);
    pushSyncIfEnabled([]);

    if (settings.shortcutEnabled) {
      triggerShortcut('CANCEL');
    }
  }

  function getLatestFeedEvent() {
    const feeds = data.events
      .filter((e) => e.type === 'feed' && !e.deleted)
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return feeds[0] || null;
  }

  function recalculateStateFromEvents(overrideHours = null, overrideReason = null, targetId = null) {
    const latest = getLatestFeedEvent();
    if (!latest) {
      data.state = {
        ...DEFAULT_DATA.state,
        updatedAt: new Date().toISOString()
      };
      return;
    }

    const useHours = (latest.id === targetId && overrideHours) ? overrideHours : (latest.intervalHours || null);
    const schedule = computeNextSchedule(new Date(latest.timestamp), useHours);
    data.state = {
      nextAlarmAt: schedule.nextAlarmAt.toISOString(),
      alarmCancelled: false,
      lastFeedAt: latest.timestamp,
      lastIntervalHours: schedule.hours,
      lastReason: (latest.id === targetId && overrideReason) ? overrideReason : schedule.reason,
      updatedAt: new Date().toISOString()
    };
  }

  // --- iOS Shortcut Deep Link ---
  function triggerShortcut(inputText) {
    const name = (settings.shortcutName || 'BeslenmeAlarmi').trim();
    const url = `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${encodeURIComponent(inputText)}`;
    window.location.href = url;
  }

  // --- Supabase Sync (Optional, Zero-Dependency REST) ---
  function isSyncConfigured() {
    return Boolean(settings.supabaseUrl && settings.supabaseKey && settings.familyCode);
  }

  function setSyncUI(status, text) {
    el.syncIndicator.className = 'sync-indicator';
    if (status === 'online') el.syncIndicator.classList.add('online');
    if (status === 'syncing') el.syncIndicator.classList.add('syncing');
    if (status === 'error') el.syncIndicator.classList.add('error');
    el.syncText.textContent = text;
  }

  function supabaseHeaders(extra = {}) {
    const h = {
      'apikey': settings.supabaseKey,
      'Content-Type': 'application/json',
      ...extra
    };
    if (settings.supabaseKey && settings.supabaseKey.startsWith('eyJ')) {
      h['Authorization'] = `Bearer ${settings.supabaseKey}`;
    }
    return h;
  }

  function baseUrl() {
    return settings.supabaseUrl.replace(/\/+$/, '');
  }

  async function pushSyncIfEnabled(eventsToPush = []) {
    if (!isSyncConfigured()) return;
    setSyncUI('syncing', 'Eşitleniyor…');
    try {
      const fam = settings.familyCode.trim();
      if (eventsToPush.length > 0) {
        const rows = eventsToPush.map((e) => ({
          id: e.id,
          family_code: fam,
          type: e.type,
          timestamp: e.timestamp,
          interval_hours: e.intervalHours ?? null,
          note: e.note ?? null,
          deleted: Boolean(e.deleted)
        }));
        const res = await fetch(`${baseUrl()}/rest/v1/baby_events?on_conflict=id`, {
          method: 'POST',
          headers: supabaseHeaders({ 'Prefer': 'resolution=merge-duplicates,return=minimal' }),
          body: JSON.stringify(rows)
        });
        if (!res.ok) throw new Error(`Events push failed: ${res.status}`);
      }

      const stateRow = {
        family_code: fam,
        next_alarm_at: data.state.nextAlarmAt,
        alarm_cancelled: Boolean(data.state.alarmCancelled),
        last_feed_at: data.state.lastFeedAt,
        last_interval_hours: data.state.lastIntervalHours,
        last_reason: data.state.lastReason || '',
        updated_at: data.state.updatedAt || new Date().toISOString()
      };
      const stateRes = await fetch(`${baseUrl()}/rest/v1/baby_state?on_conflict=family_code`, {
        method: 'POST',
        headers: supabaseHeaders({ 'Prefer': 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify([stateRow])
      });
      if (!stateRes.ok) throw new Error(`State push failed: ${stateRes.status}`);

      setSyncUI('online', `Ortak · ${fam}`);
    } catch (err) {
      console.warn('Sync push error:', err);
      setSyncUI('error', 'Eşitleme hatası');
    }
  }

  async function pullSyncIfEnabled(silent = true) {
    if (!isSyncConfigured()) {
      setSyncUI('offline', 'Yerel mod');
      return;
    }
    if (!silent) setSyncUI('syncing', 'Eşitleniyor…');
    try {
      const fam = encodeURIComponent(settings.familyCode.trim());
      const [evRes, stRes] = await Promise.all([
        fetch(`${baseUrl()}/rest/v1/baby_events?family_code=eq.${fam}&order=timestamp.desc&limit=500`, {
          headers: supabaseHeaders()
        }),
        fetch(`${baseUrl()}/rest/v1/baby_state?family_code=eq.${fam}&limit=1`, {
          headers: supabaseHeaders()
        })
      ]);

      if (!evRes.ok || !stRes.ok) throw new Error('Sync pull failed');
      const remoteEvents = await evRes.json();
      const remoteStates = await stRes.json();

      // Merge events by id
      const map = new Map();
      for (const e of data.events) map.set(e.id, e);
      for (const r of remoteEvents) {
        map.set(r.id, {
          id: r.id,
          type: r.type,
          timestamp: r.timestamp,
          intervalHours: r.interval_hours !== null ? Number(r.interval_hours) : null,
          note: r.note || '',
          deleted: Boolean(r.deleted)
        });
      }
      data.events = Array.from(map.values());

      // Take newer state
      if (remoteStates && remoteStates.length > 0) {
        const rs = remoteStates[0];
        const remoteUpdated = rs.updated_at ? new Date(rs.updated_at).getTime() : 0;
        const localUpdated = data.state.updatedAt ? new Date(data.state.updatedAt).getTime() : 0;
        if (remoteUpdated >= localUpdated) {
          data.state = {
            nextAlarmAt: rs.next_alarm_at,
            alarmCancelled: Boolean(rs.alarm_cancelled),
            lastFeedAt: rs.last_feed_at,
            lastIntervalHours: rs.last_interval_hours !== null ? Number(rs.last_interval_hours) : null,
            lastReason: rs.last_reason || '',
            updatedAt: rs.updated_at
          };
        }
      }

      saveDataToStorage();
      renderAll();
      setSyncUI('online', `Ortak · ${settings.familyCode.trim()}`);
    } catch (err) {
      console.warn('Sync pull error:', err);
      setSyncUI('error', 'Bağlantı yok');
    }
  }

  function startSyncLoop() {
    if (syncTimer) clearInterval(syncTimer);
    if (isSyncConfigured()) {
      pullSyncIfEnabled(false);
      syncTimer = setInterval(() => pullSyncIfEnabled(true), SYNC_INTERVAL_MS);
    } else {
      setSyncUI('offline', 'Yerel mod');
    }
  }

  // --- Rendering ---
  function renderHero() {
    const now = new Date();
    const { nextAlarmAt, alarmCancelled, lastFeedAt, lastIntervalHours, lastReason } = data.state;

    // Mode pill reflects current time or active interval
    const currentIsNight = isInNightWindow(now);
    const activeHours = lastIntervalHours || (currentIsNight ? 3 : 2);
    el.modeBadge.textContent = currentIsNight
      ? `🌙 Gece · +${activeHours} sa`
      : `☀️ Gündüz · +${activeHours} sa`;

    el.override2hBtn.classList.toggle('active', activeHours === 2 && !alarmCancelled && Boolean(nextAlarmAt));
    el.override3hBtn.classList.toggle('active', activeHours === 3 && !alarmCancelled && Boolean(nextAlarmAt));

    el.heroCard.classList.remove('overdue', 'cancelled');

    if (alarmCancelled) {
      el.heroCard.classList.add('cancelled');
      el.heroLabel.textContent = 'Alarm İptal Edildi';
      el.nextAlarmTime.textContent = '--:--';
      el.countdownText.textContent = 'Yeni alarm için "Emzirdik"e basın';
      el.progressFill.style.width = '0%';
      el.lastFeedInfo.textContent = lastFeedAt
        ? `Son emzirme: ${formatHHMM(new Date(lastFeedAt))}`
        : 'Henüz kayıt yok';
      el.ruleNote.textContent = '';
      el.syncAlarmBanner.classList.add('hidden');
      return;
    }

    if (!nextAlarmAt) {
      el.heroLabel.textContent = 'Sonraki Beslenme';
      el.nextAlarmTime.textContent = '--:--';
      const preview = computeNextSchedule(now);
      el.countdownText.textContent = `Şimdi emzirilirse ${formatHHMM(preview.nextAlarmAt)}`;
      el.progressFill.style.width = '0%';
      el.lastFeedInfo.textContent = 'Başlamak için aşağıdan "Emzirdik"e basın';
      el.ruleNote.textContent = preview.reason;
      el.syncAlarmBanner.classList.add('hidden');
      return;
    }

    const alarmDate = new Date(nextAlarmAt);
    const diffMs = alarmDate.getTime() - now.getTime();
    el.heroLabel.textContent = 'Sonraki Beslenme';
    el.nextAlarmTime.textContent = formatHHMM(alarmDate);

    if (diffMs <= 0) {
      el.heroCard.classList.add('overdue');
      const overText = formatRemaining(diffMs);
      el.countdownText.textContent = diffMs > -60000 ? 'Beslenme vakti geldi!' : `${overText} geçti`;
      el.progressFill.style.width = '100%';
    } else {
      el.countdownText.textContent = `${formatRemaining(diffMs)} kaldı`;
      if (lastFeedAt) {
        const start = new Date(lastFeedAt).getTime();
        const total = Math.max(1, alarmDate.getTime() - start);
        const pct = Math.min(100, Math.max(0, ((now.getTime() - start) / total) * 100));
        el.progressFill.style.width = `${pct.toFixed(1)}%`;
      } else {
        el.progressFill.style.width = '50%';
      }
    }

    el.lastFeedInfo.textContent = lastFeedAt
      ? `Son emzirme: ${formatHHMM(new Date(lastFeedAt))} (+${lastIntervalHours || activeHours} sa)`
      : 'Alarm aktif';
    el.ruleNote.textContent = lastReason || '';

    // Show quick alarm sync banner when shortcut is enabled
    if (settings.shortcutEnabled) {
      el.syncAlarmBanner.classList.remove('hidden');
      el.alarmBannerText.textContent = `iPhone Saat Alarmı: ${formatHHMM(alarmDate)}`;
    } else {
      el.syncAlarmBanner.classList.add('hidden');
    }
  }

  function renderSummaryAndTimeline() {
    const todayKey = toLocalDateKey(new Date());
    const dateInfo = formatTurkishDate(selectedDateKey);
    el.selectedDateLabel.textContent = dateInfo.title;
    el.selectedDateSub.textContent = dateInfo.sub;
    el.nextDayBtn.disabled = selectedDateKey >= todayKey;

    const dayEvents = data.events
      .filter((e) => !e.deleted && toLocalDateKey(new Date(e.timestamp)) === selectedDateKey)
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    let feeds = 0;
    let pee = 0;
    let poop = 0;
    let totalDiapers = 0;

    for (const ev of dayEvents) {
      if (ev.type === 'feed') feeds++;
      if (ev.type === 'diaper_pee') { pee++; totalDiapers++; }
      if (ev.type === 'diaper_poop') { poop++; totalDiapers++; }
      if (ev.type === 'diaper_both') { pee++; poop++; totalDiapers++; }
    }

    el.statFeeds.textContent = feeds;
    el.statPee.textContent = pee;
    el.statPoop.textContent = poop;
    el.statTotalDiapers.textContent = totalDiapers;
    el.logCountLabel.textContent = `${dayEvents.length} kayıt`;

    if (dayEvents.length === 0) {
      el.timelineList.innerHTML = `<div class="empty-state">Bu gün için henüz kayıt yok.</div>`;
      return;
    }

    const meta = {
      feed: { icon: '🍼', title: 'Beslenme' },
      diaper_pee: { icon: '💧', title: 'Çiş' },
      diaper_poop: { icon: '💩', title: 'Kaka' },
      diaper_both: { icon: '💧💩', title: 'Çiş + Kaka (1 bez)' }
    };

    el.timelineList.innerHTML = dayEvents.map((ev) => {
      const m = meta[ev.type] || { icon: '•', title: ev.type };
      const t = formatHHMM(new Date(ev.timestamp));
      const sub = ev.type === 'feed'
        ? [
            ev.intervalHours ? `+${ev.intervalHours} sa aralık` : null,
            ev.note && ev.note.includes('Elle') ? 'Elle kalibre' : null
          ].filter(Boolean).join(' · ') || 'Kaydedildi'
        : (ev.type === 'diaper_both' ? 'Toplam beze +1 sayıldı' : 'Kaydedildi');
      return `
        <div class="timeline-item">
          <div class="timeline-left">
            <div class="timeline-icon" aria-hidden="true">${m.icon}</div>
            <div>
              <div class="timeline-title">${m.title}</div>
              <div class="timeline-sub">${sub}</div>
            </div>
          </div>
          <div class="timeline-right">
            <span class="timeline-time">${t}</span>
            <button type="button" class="delete-btn" data-delete="${ev.id}" aria-label="Kaydı sil" title="Sil">✕</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderAll() {
    el.brandTitle.textContent = settings.babyName ? settings.babyName : 'Minik Takip';
    renderHero();
    renderSummaryAndTimeline();
  }

  // --- Toast ---
  function showToast(message, showUndo = false) {
    el.toastMessage.textContent = message;
    el.toastUndoBtn.classList.toggle('hidden', !showUndo);
    el.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, showUndo ? 4500 : 2800);
  }

  // --- Modals ---
  function openTimeModal() {
    const base = data.state.lastFeedAt ? new Date(data.state.lastFeedAt) : new Date();
    el.manualDateTimeInput.value = toDateTimeLocalValue(base);
    updateManualPreview();
    el.timeModal.classList.remove('hidden');
  }

  function updateManualPreview() {
    const val = el.manualDateTimeInput.value;
    if (!val) {
      el.manualPreview.textContent = 'Lütfen bir saat seçin.';
      return;
    }
    const dt = new Date(val);
    if (Number.isNaN(dt.getTime())) return;
    const sched = computeNextSchedule(dt);
    el.manualPreview.innerHTML = `Sonraki alarm: <strong>${formatHHMM(sched.nextAlarmAt)}</strong> (+${sched.hours} sa) · ${sched.reason}`;
  }

  function openSettingsModal() {
    el.shortcutEnabledToggle.checked = Boolean(settings.shortcutEnabled);
    el.shortcutNameInput.value = settings.shortcutName || 'BeslenmeAlarmi';
    el.nightStartInput.value = settings.nightStart || '00:00';
    el.dayStartInput.value = settings.dayStart || '09:00';
    el.familyCodeInput.value = settings.familyCode || '';
    el.supabaseUrlInput.value = settings.supabaseUrl || '';
    el.supabaseKeyInput.value = settings.supabaseKey || '';
    el.settingsModal.classList.remove('hidden');
  }

  function saveSettingsFromModal() {
    const newCode = el.familyCodeInput.value.trim();
    const codeChanged = newCode !== (settings.familyCode || '');
    settings = {
      ...settings,
      shortcutEnabled: el.shortcutEnabledToggle.checked,
      shortcutName: el.shortcutNameInput.value.trim() || 'BeslenmeAlarmi',
      nightStart: el.nightStartInput.value || '00:00',
      dayStart: el.dayStartInput.value || '09:00',
      familyCode: newCode,
      onboardingSkipped: newCode ? false : settings.onboardingSkipped,
      supabaseUrl: el.supabaseUrlInput.value.trim() || DEFAULT_SETTINGS.supabaseUrl,
      supabaseKey: el.supabaseKeyInput.value.trim() || DEFAULT_SETTINGS.supabaseKey
    };
    if (codeChanged) {
      data = structuredClone(DEFAULT_DATA);
    }
    saveSettingsToStorage();
    recalculateStateFromEvents();
    saveDataToStorage();
    renderAll();
    el.settingsModal.classList.add('hidden');
    showToast('Ayarlar kaydedildi', false);
    startSyncLoop();
  }

  // --- Family Onboarding (Create / Join with PIN) ---
  function normalizeCode(code) {
    return (code || '').trim().replace(/\s+/g, '-');
  }

  async function hashPin(code, pin) {
    const normalized = `${code.toLowerCase()}:${pin}`;
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    // Fallback simple hash for older contexts
    let h = 5381;
    for (let i = 0; i < normalized.length; i++) h = ((h << 5) + h) ^ normalized.charCodeAt(i);
    return `legacy-${(h >>> 0).toString(16)}`;
  }

  function showOnboardingTab(tab) {
    const isCreate = tab === 'create';
    el.tabCreateBtn.classList.toggle('active', isCreate);
    el.tabJoinBtn.classList.toggle('active', !isCreate);
    el.tabCreateBtn.setAttribute('aria-selected', String(isCreate));
    el.tabJoinBtn.setAttribute('aria-selected', String(!isCreate));
    el.createFamilyForm.classList.toggle('hidden', !isCreate);
    el.joinFamilyForm.classList.toggle('hidden', isCreate);
    el.createError.classList.add('hidden');
    el.joinError.classList.add('hidden');
  }

  function openOnboardingModal() {
    showOnboardingTab('create');
    el.onboardingModal.classList.remove('hidden');
  }

  function setFormError(targetEl, msg) {
    targetEl.textContent = msg;
    targetEl.classList.remove('hidden');
  }

  async function handleCreateFamily(e) {
    e.preventDefault();
    el.createError.classList.add('hidden');

    const babyName = el.createBabyName.value.trim();
    const familyCode = normalizeCode(el.createFamilyCode.value);
    const pin = el.createFamilyPin.value.trim();

    if (!babyName || !familyCode) {
      return setFormError(el.createError, 'Lütfen bebeğin adını ve aile kodunu girin.');
    }
    if (!/^\d{4}$/.test(pin)) {
      return setFormError(el.createError, 'PIN tam 4 rakamdan oluşmalıdır.');
    }

    el.createFamilySubmitBtn.disabled = true;
    el.createFamilySubmitBtn.textContent = 'Oluşturuluyor…';

    try {
      const pinHash = await hashPin(familyCode, pin);
      const url = `${(settings.supabaseUrl || DEFAULT_SETTINGS.supabaseUrl).replace(/\/+$/, '')}/rest/v1/baby_families`;
      const res = await fetch(url, {
        method: 'POST',
        headers: supabaseHeaders({ 'Prefer': 'return=minimal' }),
        body: JSON.stringify({ family_code: familyCode, baby_name: babyName, pin_hash: pinHash })
      });

      if (res.status === 409) {
        return setFormError(el.createError, 'Bu aile kodu zaten alınmış. Başka bir kod deneyin veya "Aileye Katıl"ı kullanın.');
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      settings.babyName = babyName;
      settings.familyCode = familyCode;
      settings.onboardingSkipped = false;
      saveSettingsToStorage();
      data = structuredClone(DEFAULT_DATA);
      saveDataToStorage();
      el.onboardingModal.classList.add('hidden');
      renderAll();
      startSyncLoop();
      showToast(`Hoş geldin ${babyName}! Kod: ${familyCode}`, false);
    } catch (err) {
      console.warn('Create family error:', err);
      setFormError(el.createError, 'Bağlantı hatası. İnternetinizi kontrol edip tekrar deneyin.');
    } finally {
      el.createFamilySubmitBtn.disabled = false;
      el.createFamilySubmitBtn.textContent = 'Aile Alanını Oluştur';
    }
  }

  async function handleJoinFamily(e) {
    e.preventDefault();
    el.joinError.classList.add('hidden');

    const familyCode = normalizeCode(el.joinFamilyCode.value);
    const pin = el.joinFamilyPin.value.trim();

    if (!familyCode || !/^\d{4}$/.test(pin)) {
      return setFormError(el.joinError, 'Aile kodunu ve 4 haneli PIN\'i girin.');
    }

    el.joinFamilySubmitBtn.disabled = true;
    el.joinFamilySubmitBtn.textContent = 'Kontrol ediliyor…';

    try {
      const url = `${(settings.supabaseUrl || DEFAULT_SETTINGS.supabaseUrl).replace(/\/+$/, '')}/rest/v1/baby_families?family_code=eq.${encodeURIComponent(familyCode)}&limit=1`;
      const res = await fetch(url, { headers: supabaseHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = await res.json();

      if (!rows || rows.length === 0) {
        return setFormError(el.joinError, 'Bu aile kodu bulunamadı. Önce "Yeni Aile Oluştur" ile oluşturun.');
      }

      const family = rows[0];
      const pinHash = await hashPin(familyCode, pin);
      if (family.pin_hash !== pinHash) {
        return setFormError(el.joinError, 'PIN hatalı. Lütfen tekrar deneyin.');
      }

      settings.babyName = family.baby_name || '';
      settings.familyCode = family.family_code;
      settings.onboardingSkipped = false;
      saveSettingsToStorage();
      data = structuredClone(DEFAULT_DATA);
      saveDataToStorage();
      el.onboardingModal.classList.add('hidden');
      renderAll();
      startSyncLoop();
      showToast(`${family.baby_name || family.family_code} verileri eşitleniyor!`, false);
    } catch (err) {
      console.warn('Join family error:', err);
      setFormError(el.joinError, 'Bağlantı hatası. İnternetinizi kontrol edip tekrar deneyin.');
    } finally {
      el.joinFamilySubmitBtn.disabled = false;
      el.joinFamilySubmitBtn.textContent = 'Giriş Yap ve Eşitle';
    }
  }

  function shiftSelectedDay(deltaDays) {
    const [y, m, d] = selectedDateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + deltaDays);
    const nextKey = toLocalDateKey(dt);
    const todayKey = toLocalDateKey(new Date());
    if (nextKey > todayKey) return;
    selectedDateKey = nextKey;
    renderSummaryAndTimeline();
  }

  // --- Wire Events ---
  el.feedNowBtn.addEventListener('click', () => recordFeed(new Date()));
  el.override2hBtn.addEventListener('click', () => overrideCurrentInterval(2));
  el.override3hBtn.addEventListener('click', () => overrideCurrentInterval(3));

  document.querySelectorAll('[data-diaper]').forEach((btn) => {
    btn.addEventListener('click', () => recordDiaper(btn.dataset.diaper));
  });

  el.timelineList.addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-delete]');
    if (delBtn) deleteEvent(delBtn.dataset.delete);
  });

  el.toastUndoBtn.addEventListener('click', handleUndo);

  el.prevDayBtn.addEventListener('click', () => shiftSelectedDay(-1));
  el.nextDayBtn.addEventListener('click', () => shiftSelectedDay(1));

  // Alarm quick sync
  el.syncAlarmBanner.addEventListener('click', () => {
    if (data.state.nextAlarmAt && !data.state.alarmCancelled) {
      triggerShortcut(formatHHMM(new Date(data.state.nextAlarmAt)));
    }
  });
  el.alarmQuickBtn.addEventListener('click', () => {
    if (!settings.shortcutEnabled) {
      openSettingsModal();
      showToast('Önce Kestirme ayarını açın', false);
      return;
    }
    if (data.state.nextAlarmAt && !data.state.alarmCancelled) {
      triggerShortcut(formatHHMM(new Date(data.state.nextAlarmAt)));
    } else {
      showToast('Aktif alarm yok', false);
    }
  });

  // Time modal
  el.editTimeBtn.addEventListener('click', openTimeModal);
  el.cancelTimeModalBtn.addEventListener('click', () => el.timeModal.classList.add('hidden'));
  el.manualDateTimeInput.addEventListener('input', updateManualPreview);
  document.querySelectorAll('[data-offset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mins = Number(btn.dataset.offset);
      const dt = new Date(Date.now() + mins * 60000);
      el.manualDateTimeInput.value = toDateTimeLocalValue(dt);
      updateManualPreview();
    });
  });
  el.saveTimeModalBtn.addEventListener('click', () => {
    const val = el.manualDateTimeInput.value;
    if (!val) return;
    const dt = new Date(val);
    if (Number.isNaN(dt.getTime())) return;
    el.timeModal.classList.add('hidden');
    recordFeed(dt, null, 'Elle girilen saatle kalibre edildi');
  });

  // Snooze modal
  el.snoozeBtn.addEventListener('click', () => el.snoozeModal.classList.remove('hidden'));
  el.closeSnoozeModalBtn.addEventListener('click', () => el.snoozeModal.classList.add('hidden'));
  document.querySelectorAll('[data-snooze]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mins = Number(btn.dataset.snooze);
      el.snoozeModal.classList.add('hidden');
      snoozeAlarm(mins);
    });
  });
  el.cancelAlarmBtn.addEventListener('click', () => {
    el.snoozeModal.classList.add('hidden');
    cancelAlarm();
  });

  // Settings modal
  el.settingsBtn.addEventListener('click', openSettingsModal);
  el.syncStatusBtn.addEventListener('click', openSettingsModal);
  el.closeSettingsBtn.addEventListener('click', () => el.settingsModal.classList.add('hidden'));
  el.saveSettingsBtn.addEventListener('click', saveSettingsFromModal);
  el.syncNowBtn.addEventListener('click', () => {
    saveSettingsFromModal();
    pullSyncIfEnabled(false);
  });
  el.testShortcutBtn.addEventListener('click', () => {
    settings.shortcutName = el.shortcutNameInput.value.trim() || 'BeslenmeAlarmi';
    saveSettingsToStorage();
    const testDate = new Date(Date.now() + 2 * 60000);
    triggerShortcut(formatHHMM(testDate));
  });

  // Export & Clear
  el.exportDataBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minik-takip-yedek-${toLocalDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  el.clearDataBtn.addEventListener('click', () => {
    if (!confirm('Bu telefondaki tüm yerel kayıtlar silinecek. Emin misiniz?')) return;
    data = structuredClone(DEFAULT_DATA);
    saveDataToStorage();
    renderAll();
    el.settingsModal.classList.add('hidden');
    showToast('Yerel veriler temizlendi', false);
  });

  el.switchFamilyBtn.addEventListener('click', () => {
    el.settingsModal.classList.add('hidden');
    openOnboardingModal();
  });

  el.tabCreateBtn.addEventListener('click', () => showOnboardingTab('create'));
  el.tabJoinBtn.addEventListener('click', () => showOnboardingTab('join'));
  el.createFamilyForm.addEventListener('submit', handleCreateFamily);
  el.joinFamilyForm.addEventListener('submit', handleJoinFamily);
  el.skipOnboardingBtn.addEventListener('click', () => {
    settings.onboardingSkipped = true;
    saveSettingsToStorage();
    el.onboardingModal.classList.add('hidden');
    showToast('Yerel modda açıldı. İstediğiniz zaman Ayarlar\'dan aile oluşturabilirsiniz.', false);
  });

  // Close modals on backdrop tap
  [el.timeModal, el.snoozeModal, el.settingsModal].forEach((modal) => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  });

  // Service worker registration
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // Initial render + 15s countdown tick
  renderAll();
  if (!settings.familyCode && !settings.onboardingSkipped) {
    openOnboardingModal();
  }
  setInterval(renderHero, 15000);
  startSyncLoop();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      renderHero();
      if (isSyncConfigured()) pullSyncIfEnabled(true);
    }
  });
})();
