(() => {
  'use strict';

  const KEY = 'steadpage-preview-v1';
  const LEGACY_KEY = 'daymark-preview-v1';
  const DEFAULT_HABITS = [
    { id: 'diary', name: 'Diary & self-reporting', color: 'sage' },
    { id: 'discipline', name: 'Discipline', color: 'clay' },
    { id: 'learning', name: 'Homework & revision', color: 'blue' },
    { id: 'timetable', name: 'Fixed timetable', color: 'gold' }
  ];
  const STATUS = { planned: 'Planned', done: 'Done', partial: 'Partial', missed: 'Missed', rescheduled: 'Rescheduled' };
  const $ = (selector) => document.querySelector(selector);
  const safeRead = () => {
    try {
      const current = localStorage.getItem(KEY);
      if (current) return JSON.parse(current);
      const legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy) {
        localStorage.setItem(KEY, legacy);
        return JSON.parse(legacy);
      }
      return null;
    } catch { return null; }
  };
  const saved = safeRead();
  const state = saved && typeof saved === 'object' ? saved : { habits: DEFAULT_HABITS.map((habit) => ({ ...habit })), activities: [], dayNotes: {}, weekNotes: {}, journal: {} };
  state.habits = Array.isArray(state.habits) ? state.habits : DEFAULT_HABITS.map((habit) => ({ ...habit }));
  state.activities = Array.isArray(state.activities) ? state.activities : [];
  state.dayNotes = state.dayNotes && typeof state.dayNotes === 'object' ? state.dayNotes : {};
  state.weekNotes = state.weekNotes && typeof state.weekNotes === 'object' ? state.weekNotes : {};
  state.journal = state.journal && typeof state.journal === 'object' ? state.journal : {};
  state.settings = state.settings && typeof state.settings === 'object' ? state.settings : {
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    mentorOptIn: true,
    includeJournalInReview: false,
    remindersEnabled: false,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00'
  };
  const localReminded = new Set();
  let filterHabit = '';
  let toastTimer;
  let currentUser = null;
  let reminderTimer = null;
  let serverAvailable = false;
  let activeReminder = null;
  const cachedReviews = new Map();

  async function apiRequest(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function syncAccountUI() {
    const badgeText = $('#sync-badge-text');
    const accountBtn = $('#account-open');
    const modeCopy = $('#settings-mode-copy');
    const accountFields = $('#account-settings-fields');
    const saveSettingsBtn = $('#save-settings');
    const signOutBtn = $('#sign-out-btn');
    const resetBtn = $('#reset-data');
    const deleteAccountBtn = $('#delete-account-btn');
    if (currentUser) {
      if (badgeText) badgeText.textContent = 'Synced to your account';
      if (accountBtn) {
        accountBtn.hidden = false;
        accountBtn.textContent = currentUser.displayName || currentUser.email;
      }
      if (modeCopy) modeCopy.textContent = `Signed in as ${currentUser.email}. Journal pages are encrypted at rest and isolated to your account.`;
      if (accountFields) accountFields.hidden = false;
      if (saveSettingsBtn) saveSettingsBtn.hidden = false;
      if (signOutBtn) signOutBtn.hidden = false;
      if (resetBtn) resetBtn.hidden = true;
      if (deleteAccountBtn) deleteAccountBtn.hidden = false;
      if ($('#setting-timezone')) $('#setting-timezone').value = currentUser.timezone || 'UTC';
      if ($('#setting-mentor-opt-in')) $('#setting-mentor-opt-in').checked = currentUser.mentorOptIn !== false;
      if ($('#setting-include-journal')) $('#setting-include-journal').checked = Boolean(currentUser.includeJournalInReview);
      if ($('#setting-reminders')) $('#setting-reminders').checked = Boolean(currentUser.remindersEnabled);
      if ($('#setting-quiet-start')) $('#setting-quiet-start').value = currentUser.quietHoursStart || '22:00';
      if ($('#setting-quiet-end')) $('#setting-quiet-end').value = currentUser.quietHoursEnd || '07:00';
    } else {
      if (badgeText) badgeText.textContent = 'Private on this device';
      if (accountBtn) {
        accountBtn.hidden = !serverAvailable;
        accountBtn.textContent = 'Sign in';
      }
      if (modeCopy) {
        modeCopy.textContent = serverAvailable
          ? 'Saved privately in this browser. You can also sign in to sync with your account, or use Download my data / Import backup.'
          : 'Saved privately in this browser—no sign-in required. Use Download my data or Import backup to move your records between devices.';
      }
      if (accountFields) accountFields.hidden = false;
      if (saveSettingsBtn) saveSettingsBtn.hidden = false;
      if (signOutBtn) signOutBtn.hidden = true;
      if (resetBtn) resetBtn.hidden = false;
      if (deleteAccountBtn) deleteAccountBtn.hidden = true;
      if ($('#setting-timezone')) $('#setting-timezone').value = state.settings.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      if ($('#setting-mentor-opt-in')) $('#setting-mentor-opt-in').checked = state.settings.mentorOptIn !== false;
      if ($('#setting-include-journal')) $('#setting-include-journal').checked = Boolean(state.settings.includeJournalInReview);
      if ($('#setting-reminders')) $('#setting-reminders').checked = Boolean(state.settings.remindersEnabled);
      if ($('#setting-quiet-start')) $('#setting-quiet-start').value = state.settings.quietHoursStart || '22:00';
      if ($('#setting-quiet-end')) $('#setting-quiet-end').value = state.settings.quietHoursEnd || '07:00';
    }
  }

  function applyWorkspace(ws) {
    if (!ws) return;
    currentUser = ws.user || currentUser;
    state.habits = Array.isArray(ws.habits) ? ws.habits : [];
    state.activities = Array.isArray(ws.activities) ? ws.activities : [];
    state.dayNotes = ws.dayNotes || {};
    state.weekNotes = ws.weekNotes || {};
    state.journal = ws.journal || {};
    syncAccountUI();
    render();
    startReminderLoop();
  }

  function updateNotificationStatus() {
    const el = $('#notification-status');
    if (!el) return;
    if (!('Notification' in window)) {
      el.textContent = 'Browser notifications: not supported (in-app banner active)';
    } else if (Notification.permission === 'granted') {
      el.textContent = 'Browser notifications: allowed';
    } else if (Notification.permission === 'denied') {
      el.textContent = 'Browser notifications: blocked in browser (in-app banner active)';
    } else {
      el.textContent = 'Browser notifications: will prompt when enabled';
    }
  }

  function showReminderBanner(reminder) {
    activeReminder = reminder;
    const banner = $('#reminder-banner');
    const text = $('#reminder-banner-text');
    if (!banner || !text || !reminder) return;
    text.textContent = `Scheduled for ${reminder.time}: “${reminder.title}”`;
    banner.hidden = false;
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('Steadpage timetable reminder', {
          body: `${reminder.time} — ${reminder.title}`,
          icon: '/icon.svg'
        });
      } catch {
        // Ignore Notification constructor errors in restricted contexts
      }
    }
  }

  function hideReminderBanner() {
    activeReminder = null;
    const banner = $('#reminder-banner');
    if (banner) banner.hidden = true;
  }

  async function checkDueReminders() {
    const activeSettings = currentUser || state.settings;
    if (!activeSettings || !activeSettings.remindersEnabled) return;
    if (currentUser) {
      try {
        const data = await apiRequest('/api/reminders/due');
        if (data.reminders && data.reminders.length) {
          showReminderBanner(data.reminders[0]);
        }
      } catch {
        // Ignore transient network errors for background reminder poll
      }
      return;
    }
    const now = new Date();
    const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const qStart = activeSettings.quietHoursStart || '22:00';
    const qEnd = activeSettings.quietHoursEnd || '07:00';
    const inQuiet = qStart <= qEnd ? (nowTime >= qStart && nowTime < qEnd) : (nowTime >= qStart || nowTime < qEnd);
    if (inQuiet) return;
    const due = countActivities(today).find((a) => {
      if (!a.time || statusFor(a, today) !== 'planned') return false;
      const key = `${today}:${a.id}:${a.time}`;
      return a.time <= nowTime && !localReminded.has(key);
    });
    if (due) {
      localReminded.add(`${today}:${due.id}:${due.time}`);
      showReminderBanner({ id: due.id, title: due.title, time: due.time, date: today });
    }
  }

  function startReminderLoop() {
    clearInterval(reminderTimer);
    const activeSettings = currentUser || state.settings;
    if (!activeSettings || !activeSettings.remindersEnabled) {
      hideReminderBanner();
      return;
    }
    checkDueReminders();
    reminderTimer = setInterval(checkDueReminders, 60000);
  }

  const isoLocal = (date) => {
    const d = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 10);
  };
  const today = isoLocal(new Date());
  const dateInput = $('#selected-date');
  const reviewInput = $('#review-date');
  const journalInput = $('#journal-date');
  dateInput.value = today;
  reviewInput.value = today;
  if (journalInput) journalInput.value = today;
  const selectedDate = () => dateInput.value || today;
  const habitById = (id) => state.habits.find((habit) => habit.id === id);
  const persist = () => {
    if (currentUser) return true;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch {
      showToast('Could not save. Check your browser storage settings.');
      return false;
    }
  };
  const syncHabits = () => {
    if (!currentUser) return;
    apiRequest('/api/habits', { method: 'PUT', body: JSON.stringify({ habits: state.habits }) }).catch(() => showToast('Could not sync habits.'));
  };
  const syncActivity = (activity) => {
    if (!currentUser) return;
    apiRequest('/api/activities', { method: 'POST', body: JSON.stringify(activity) }).catch(() => showToast('Could not sync activity.'));
  };
  const syncStatus = (activityId, date, status) => {
    if (!currentUser) return;
    apiRequest(`/api/activities/${encodeURIComponent(activityId)}/status`, { method: 'PUT', body: JSON.stringify({ date, status }) }).catch(() => showToast('Could not sync status.'));
  };
  const showToast = (message) => {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
  };
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const localDateFromIso = (iso) => new Date(`${iso}T12:00:00`);
  const prettyDate = (iso, options = { weekday: 'long', month: 'long', day: 'numeric' }) => new Intl.DateTimeFormat(undefined, options).format(localDateFromIso(iso));
  const changeIsoDate = (iso, amount) => {
    const date = localDateFromIso(iso);
    date.setDate(date.getDate() + amount);
    return isoLocal(date);
  };
  const occurrence = (activity, date) => {
    if (date < activity.date) return false;
    if (activity.repeat === 'daily') return true;
    if (activity.repeat === 'weekdays') {
      const day = localDateFromIso(date).getDay();
      return day !== 0 && day !== 6;
    }
    if (activity.repeat === 'weekly') return localDateFromIso(date).getDay() === localDateFromIso(activity.date).getDay();
    return activity.date === date;
  };
  const statusFor = (activity, date) => (activity.statusByDate && activity.statusByDate[date]) || 'planned';
  const countActivities = (date) => state.activities.filter((activity) => occurrence(activity, date));

  function renderHabits() {
    const list = $('#habit-list');
    list.innerHTML = state.habits.map((habit) => {
      const count = countActivities(selectedDate()).filter((activity) => activity.habitId === habit.id).length;
      const pausedClass = habit.paused ? ' is-paused' : '';
      return `<div class="habit-row"><button type="button" class="habit-item${pausedClass}" data-habit-filter="${esc(habit.id)}" aria-pressed="${filterHabit === habit.id}"><span class="habit-color ${esc(habit.color)}"></span><span>${esc(habit.name)}${habit.paused ? ' (paused)' : ''}</span><span class="habit-count">${count}</span></button><button class="habit-edit" type="button" data-edit-habit="${esc(habit.id)}" aria-label="Edit ${esc(habit.name)}">···</button></div>`;
    }).join('');
    list.querySelectorAll('[data-habit-filter]').forEach((button) => button.addEventListener('click', () => {
      filterHabit = filterHabit === button.dataset.habitFilter ? '' : button.dataset.habitFilter;
      render();
    }));
    list.querySelectorAll('[data-edit-habit]').forEach((button) => button.addEventListener('click', () => openHabitDialog(button.dataset.editHabit)));
  }

  function renderHabitManager() {
    const list = $('#habit-manage-list');
    if (!list) return;
    list.innerHTML = state.habits.length ? state.habits.map((habit, index) => `<div class="habit-manage-row"><span class="habit-color ${esc(habit.color)}"></span><span class="habit-manage-name${habit.paused ? ' is-paused' : ''}">${esc(habit.name)}</span><button class="button button-outline" type="button" data-move-habit="${esc(habit.id)}" data-dir="-1" aria-label="Move ${esc(habit.name)} up" ${index === 0 ? 'disabled' : ''}>↑</button><button class="button button-outline" type="button" data-move-habit="${esc(habit.id)}" data-dir="1" aria-label="Move ${esc(habit.name)} down" ${index === state.habits.length - 1 ? 'disabled' : ''}>↓</button><button class="button button-outline" type="button" data-pause-habit="${esc(habit.id)}">${habit.paused ? 'Resume' : 'Pause'}</button><button class="button button-outline" type="button" data-manage-habit="${esc(habit.id)}">Edit</button></div>`).join('') : '<p class="settings-copy">No habits yet. Add one that fits your routine.</p>';
    list.querySelectorAll('[data-move-habit]').forEach((button) => button.addEventListener('click', () => {
      const idx = state.habits.findIndex((item) => item.id === button.dataset.moveHabit);
      const next = idx + Number(button.dataset.dir);
      if (idx < 0 || next < 0 || next >= state.habits.length) return;
      const [moved] = state.habits.splice(idx, 1);
      state.habits.splice(next, 0, moved);
      persist();
      syncHabits();
      render();
    }));
    list.querySelectorAll('[data-pause-habit]').forEach((button) => button.addEventListener('click', () => {
      const habit = habitById(button.dataset.pauseHabit);
      if (!habit) return;
      habit.paused = !habit.paused;
      persist();
      syncHabits();
      render();
      showToast(habit.paused ? `Paused “${habit.name}”.` : `Resumed “${habit.name}”.`);
    }));
    list.querySelectorAll('[data-manage-habit]').forEach((button) => button.addEventListener('click', () => {
      closeDialog($('#habit-manage-dialog'));
      openHabitDialog(button.dataset.manageHabit);
    }));
  }

  function toMinutes(timeStr) {
    if (!timeStr || !timeStr.includes(':')) return null;
    const [h, m] = timeStr.split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
  }

  function computeOverlaps(items) {
    const overlaps = new Map();
    const timed = items
      .map((item) => {
        const start = toMinutes(item.time);
        if (start === null) return null;
        const duration = Math.max(5, Number(item.duration) || 30);
        return { id: item.id, title: item.title, start, end: start + duration };
      })
      .filter(Boolean);
    for (let i = 0; i < timed.length; i++) {
      for (let j = i + 1; j < timed.length; j++) {
        if (timed[i].start < timed[j].end && timed[j].start < timed[i].end) {
          if (!overlaps.has(timed[i].id)) overlaps.set(timed[i].id, timed[j].title);
          if (!overlaps.has(timed[j].id)) overlaps.set(timed[j].id, timed[i].title);
        }
      }
    }
    return overlaps;
  }

  function renderActivityCard(activity, date, overlapTitle) {
    const status = statusFor(activity, date);
    const habit = habitById(activity.habitId);
    const meta = [];
    if (activity.time) meta.push(`<span>◷ ${esc(new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: activity.time.endsWith(':00') ? undefined : '2-digit' }).format(new Date(`2000-01-01T${activity.time}:00`)))}</span>`);
    if (activity.duration) meta.push(`<span>· ${Number(activity.duration)} min</span>`);
    if (habit) meta.push(`<span><i class="category-dot ${esc(habit.color)}"></i>${esc(habit.name)}</span>`);
    const options = Object.entries(STATUS).map(([value, label]) => `<option value="${value}" ${status === value ? 'selected' : ''}>${label}</option>`).join('');
    const overlapBadge = overlapTitle ? `<span class="overlap-badge">Overlaps with ${esc(overlapTitle)}</span>` : '';
    const copyTomorrow = status === 'rescheduled'
      ? `<button type="button" class="button button-small button-outline" data-copy-tomorrow="${esc(activity.id)}" title="Add a planned copy to tomorrow">→ Tomorrow</button>`
      : '';
    return `<article class="activity-card status-${esc(status)}" data-id="${esc(activity.id)}">
      <button class="activity-check ${status === 'done' ? 'is-done' : ''}" type="button" data-toggle="${esc(activity.id)}" aria-label="${status === 'done' ? 'Mark as planned' : 'Mark as done'}" title="${status === 'done' ? 'Mark as planned' : 'Mark as done'}">${status === 'done' ? '✓' : ''}</button>
      <div class="activity-main"><div class="activity-title-line"><span class="activity-title">${esc(activity.title)}</span>${overlapBadge}</div><div class="activity-meta">${meta.join('')}</div>${activity.note ? `<p class="activity-note">${esc(activity.note)}</p>` : ''}</div>
      <div class="activity-actions">${copyTomorrow}<select class="status-select" data-status="${esc(activity.id)}" aria-label="Status for ${esc(activity.title)}">${options}</select><button class="more-button" type="button" data-edit="${esc(activity.id)}" aria-label="Edit ${esc(activity.title)}">···</button></div>
    </article>`;
  }

  function renderReview(date) {
    const review = $('#daily-review');
    const mentorEnabled = currentUser ? currentUser.mentorOptIn : state.settings.mentorOptIn !== false;
    if (!mentorEnabled) {
      review.innerHTML = '<div class="review-card"><p class="eyebrow">MENTOR REVIEW PAUSED</p><p>Grounded mentor observations are turned off in your settings. You can re-enable them anytime.</p></div>';
      return;
    }
    const activities = countActivities(date);
    if (currentUser) {
      const savedReview = cachedReviews.get(date);
      if (savedReview && savedReview.status !== 'dismissed') {
        review.innerHTML = `<div class="review-card"><p class="eyebrow">GROUNDED MENTOR REVIEW · ${esc(date)}</p><p>${esc(savedReview.observation)}</p><p class="review-next">${esc(savedReview.suggestion)}</p><p class="review-evidence">Evidence: ${esc(savedReview.evidenceSummary)}</p><div class="review-actions"><button type="button" class="button button-small button-outline" id="generate-review-btn">Regenerate</button><button type="button" class="button button-small button-quiet" id="dismiss-review-btn">Dismiss</button></div></div>`;
        $('#generate-review-btn')?.addEventListener('click', () => requestServerReview(date));
        $('#dismiss-review-btn')?.addEventListener('click', () => dismissServerReview(date, savedReview.id));
        return;
      }
    }
    const counts = Object.fromEntries(Object.keys(STATUS).map((status) => [status, activities.filter((activity) => statusFor(activity, date) === status).length]));
    const done = counts.done;
    const closed = done + counts.partial + counts.missed + counts.rescheduled;
    const hasUpdate = closed > 0;
    if (!activities.length && !currentUser) {
      review.innerHTML = '';
      return;
    }
    let summary = !activities.length
      ? 'No activities are scheduled for this date yet.'
      : hasUpdate
        ? `You recorded <b>${done} ${done === 1 ? 'activity' : 'activities'} done</b>${counts.partial ? ` and ${counts.partial} partial` : ''}${counts.missed ? `. ${counts.missed} ${counts.missed === 1 ? 'item was' : 'items were'} marked missed` : ''}${counts.rescheduled ? `. ${counts.rescheduled} moved for another time` : ''}.`
        : `You have ${activities.length} ${activities.length === 1 ? 'activity' : 'activities'} planned. Your review will grow as you record what happens.`;
    const suggestion = counts.missed || counts.partial
      ? 'If something slipped, you could make the next step smaller or choose a more workable time.'
      : done === activities.length && hasUpdate
        ? 'You followed through on what you planned. Take a moment to notice what helped.'
        : 'Plans are allowed to change. Choose the next useful step at your own pace.';
    const serverBtn = currentUser ? '<div class="review-actions"><button type="button" class="button button-small button-outline" id="generate-review-btn">Generate grounded mentor review</button></div>' : '';
    review.innerHTML = `<div class="review-card"><p class="eyebrow">TODAY'S REVIEW · BASED ON ${activities.length} ${activities.length === 1 ? 'ACTIVITY' : 'ACTIVITIES'} YOU RECORDED</p><p>${summary}</p><p class="review-next">${suggestion}</p>${serverBtn}</div>`;
    $('#generate-review-btn')?.addEventListener('click', () => requestServerReview(date));
  }

  async function requestServerReview(date) {
    try {
      const data = await apiRequest('/api/mentor/review', {
        method: 'POST',
        body: JSON.stringify({ scope: 'day', date })
      });
      cachedReviews.set(date, data.review);
      renderReview(date);
      showToast('Grounded review ready.');
    } catch (err) {
      showToast(err.message || 'Could not generate review.');
    }
  }

  async function dismissServerReview(date, id) {
    try {
      await apiRequest(`/api/mentor/review/${encodeURIComponent(id)}/dismiss`, { method: 'POST' });
      cachedReviews.delete(date);
      renderReview(date);
    } catch {
      cachedReviews.delete(date);
      renderReview(date);
    }
  }

  function renderDay() {
    const date = selectedDate();
    const dateObj = localDateFromIso(date);
    $('#weekday-short').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(dateObj).toUpperCase();
    $('#day-number').textContent = new Intl.DateTimeFormat(undefined, { day: '2-digit' }).format(dateObj);
    $('#month-short').textContent = new Intl.DateTimeFormat(undefined, { month: 'short' }).format(dateObj).toUpperCase();
    $('#long-date').textContent = prettyDate(date).toUpperCase();
    $('#day-note').value = state.dayNotes[date] || '';

    const activeHabit = filterHabit ? habitById(filterHabit) : null;
    if ($('#filter-banner')) {
      $('#filter-banner').hidden = !activeHabit;
      if (activeHabit) $('#filter-label').textContent = `Showing only “${activeHabit.name}”`;
    }
    const mobileBar = $('#mobile-habit-bar');
    if (mobileBar) {
      mobileBar.innerHTML = `<button type="button" class="mobile-habit-pill${!filterHabit ? ' is-active' : ''}" data-mobile-habit="">All</button>` +
        state.habits.map((h) => `<button type="button" class="mobile-habit-pill${filterHabit === h.id ? ' is-active' : ''}" data-mobile-habit="${esc(h.id)}"><span class="habit-color ${esc(h.color)}"></span>${esc(h.name)}</button>`).join('');
      mobileBar.querySelectorAll('[data-mobile-habit]').forEach((btn) => btn.addEventListener('click', () => {
        filterHabit = btn.dataset.mobileHabit;
        render();
      }));
    }
    const items = countActivities(date).filter((activity) => !filterHabit || activity.habitId === filterHabit).sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
    const overlaps = computeOverlaps(countActivities(date));
    const list = $('#activity-list');
    list.innerHTML = items.map((activity) => renderActivityCard(activity, date, overlaps.get(activity.id))).join('');
    $('#empty-state').hidden = items.length > 0 || Boolean(filterHabit);
    $('#activity-list').hidden = items.length === 0;
    const all = countActivities(date);
    const doneCount = all.filter((activity) => statusFor(activity, date) === 'done').length;
    const totalMinutes = all.reduce((sum, activity) => sum + (Number(activity.duration) || 0), 0);
    const hoursLabel = totalMinutes >= 60
      ? `${Math.floor(totalMinutes / 60)}h${totalMinutes % 60 ? ` ${totalMinutes % 60}m` : ''}`
      : `${totalMinutes}m`;
    const scheduledSuffix = totalMinutes > 0 ? ` · ${hoursLabel} scheduled` : '';
    const percent = all.length ? Math.round(doneCount / all.length * 100) : 0;
    $('#progress-count').innerHTML = `${doneCount} <small>of ${all.length} ${all.length === 1 ? 'activity' : 'activities'}${scheduledSuffix}</small>`;
    $('#progress-percent').textContent = `${percent}%`;
    $('#progress-ring').style.setProperty('--progress', `${percent}%`);
    $('#progress-ring').setAttribute('aria-label', `${percent}% complete`);
    $('#progress-message').textContent = all.length ? (percent === 100 ? 'You made room for what mattered to you.' : 'A plan is a guide. Let the day take its shape.') : 'A fresh page. What would you like to make room for?';
    renderReview(date);
    renderHabits();
    list.querySelectorAll('[data-toggle]').forEach((button) => button.addEventListener('click', () => {
      const activity = state.activities.find((item) => item.id === button.dataset.toggle);
      if (!activity) return;
      activity.statusByDate = activity.statusByDate || {};
      const nextStatus = statusFor(activity, date) === 'done' ? 'planned' : 'done';
      activity.statusByDate[date] = nextStatus;
      persist(); syncStatus(activity.id, date, nextStatus); render();
    }));
    list.querySelectorAll('[data-status]').forEach((select) => select.addEventListener('change', () => {
      const activity = state.activities.find((item) => item.id === select.dataset.status);
      if (!activity) return;
      activity.statusByDate = activity.statusByDate || {};
      activity.statusByDate[date] = select.value;
      persist(); syncStatus(activity.id, date, select.value); render();
      showToast('Your update is saved.');
    }));
    list.querySelectorAll('[data-edit]').forEach((button) => button.addEventListener('click', () => openActivityDialog(button.dataset.edit)));
    list.querySelectorAll('[data-copy-tomorrow]').forEach((button) => button.addEventListener('click', () => {
      const source = state.activities.find((item) => item.id === button.dataset.copyTomorrow);
      if (!source) return;
      const nextDate = changeIsoDate(date, 1);
      const copy = {
        id: globalThis.crypto?.randomUUID ? crypto.randomUUID() : `activity-${Date.now()}`,
        title: source.title,
        habitId: source.habitId,
        time: source.time,
        duration: source.duration,
        repeat: 'none',
        note: source.note,
        date: nextDate,
        statusByDate: {}
      };
      state.activities.push(copy);
      persist();
      syncActivity(copy);
      showToast(`Added a planned copy for ${prettyDate(nextDate, { month: 'short', day: 'numeric' })}.`);
    }));
  }

  function renderWeeklyReview() {
    const end = reviewInput.value || today;
    const days = Array.from({ length: 7 }, (_, index) => changeIsoDate(end, index - 6));
    const all = days.flatMap((date) => countActivities(date).map((activity) => ({ activity, date, status: statusFor(activity, date) })));
    const done = all.filter((entry) => entry.status === 'done').length;
    const partial = all.filter((entry) => entry.status === 'partial').length;
    const missed = all.filter((entry) => entry.status === 'missed').length;
    const updated = all.filter((entry) => entry.status !== 'planned').length;
    const loggedDays = new Set(all.filter((entry) => entry.status !== 'planned').map((entry) => entry.date)).size;
    const bars = days.map((date) => {
      const todays = all.filter((entry) => entry.date === date);
      const complete = todays.filter((entry) => entry.status === 'done').length;
      const percent = todays.length ? Math.round(complete / todays.length * 100) : 0;
      const dayName = new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(localDateFromIso(date));
      return `<div class="week-bar-row"><span>${dayName} ${localDateFromIso(date).getDate()}</span><div class="week-bar-track" role="img" aria-label="${dayName}: ${complete} of ${todays.length} completed"><div class="week-bar-fill" style="width:${percent}%"></div></div><span>${complete}/${todays.length}</span></div>`;
    }).join('');
    let summary;
    if (!all.length) summary = 'No activities were scheduled in these seven days. You can begin with one small plan whenever you are ready.';
    else if (!updated) summary = `${all.length} activities were planned, but none have a recorded status yet. This is a useful moment to check in—what would make recording feel easier?`;
    else summary = `Across ${loggedDays} ${loggedDays === 1 ? 'day' : 'days'} with updates, you recorded <strong>${done} done</strong>${partial ? `, ${partial} partial` : ''}${missed ? `, and ${missed} missed` : ''}. These are your entries for ${prettyDate(days[0], { month: 'short', day: 'numeric' })}–${prettyDate(end, { month: 'short', day: 'numeric' })}. Consider what made it easier to show up, and whether any plan needs a smaller first step.`;
    $('#weekly-review-content').innerHTML = `<div class="week-stats"><div class="week-stat"><span>ACTIVITIES PLANNED</span><b>${all.length}</b></div><div class="week-stat"><span>RECORDED DONE</span><b>${done}</b></div><div class="week-stat"><span>DAYS WITH UPDATES</span><b>${loggedDays}/7</b></div></div><div class="week-bars">${bars}</div><div class="week-summary"><strong>Based on your recorded activity.</strong> ${summary}</div>`;
    $('#week-note').value = state.weekNotes[end] || '';
  }

  function renderJournal() {
    if (!journalInput) return;
    const date = journalInput.value || today;
    $('#journal-long-date').textContent = prettyDate(date).toUpperCase();
    const record = state.journal[date] || {};
    $('#journal-entry').value = record.entry || '';
    $('#journal-mirror').value = record.mirror || '';
    document.querySelectorAll('.mood-chip').forEach((chip) => {
      const selected = record.mood === chip.dataset.mood;
      chip.classList.toggle('is-selected', selected);
      chip.setAttribute('aria-pressed', String(selected));
    });
    const hasContent = Boolean((record.entry && record.entry.trim()) || (record.mirror && record.mirror.trim()) || record.mood);
    if ($('#journal-delete')) $('#journal-delete').hidden = !hasContent;
    const query = ($('#journal-search')?.value || '').trim().toLowerCase();
    const historyEl = $('#journal-history');
    const entries = Object.entries(state.journal)
      .filter(([, value]) => value && ((value.entry && value.entry.trim()) || (value.mirror && value.mirror.trim()) || value.mood))
      .filter(([entryDate, value]) => {
        if (!query) return true;
        const hay = `${entryDate} ${value.mood || ''} ${value.entry || ''} ${value.mirror || ''}`.toLowerCase();
        return hay.includes(query);
      })
      .sort(([a], [b]) => b.localeCompare(a));
    historyEl.innerHTML = entries.length
      ? entries.map(([entryDate, value]) => {
          const text = (value.entry || value.mirror || '').trim();
          const excerpt = text ? esc(text.slice(0, 120)) + (text.length > 120 ? '…' : '') : 'Feeling recorded';
          return `<button type="button" class="journal-history-item" data-journal-date="${esc(entryDate)}"><div><span class="journal-history-date">${esc(prettyDate(entryDate, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase())}</span><p class="journal-history-excerpt">${excerpt}</p></div>${value.mood ? `<span class="journal-history-mood">${esc(value.mood)}</span>` : ''}</button>`;
        }).join('')
      : `<p class="settings-copy">${query ? 'No journal pages match your search.' : 'No past journal pages yet. Your entries stay private in this browser.'}</p>`;
    historyEl.querySelectorAll('[data-journal-date]').forEach((button) => button.addEventListener('click', () => {
      journalInput.value = button.dataset.journalDate;
      renderJournal();
    }));
  }

  function render() {
    renderDay();
    renderJournal();
    renderWeeklyReview();
    renderHabitManager();
  }

  function updateCategoryOptions(selected) {
    $('#activity-category').innerHTML = state.habits.map((habit) => `<option value="${esc(habit.id)}" ${habit.id === selected ? 'selected' : ''}>${esc(habit.name)}</option>`).join('') || '<option value="">No habit selected</option>';
  }

  const activityDialog = $('#activity-dialog');
  function openActivityDialog(id) {
    const activity = state.activities.find((item) => item.id === id);
    $('#activity-form').reset();
    $('#activity-id').value = activity ? activity.id : '';
    $('#activity-title').value = activity ? activity.title : '';
    $('#activity-time').value = activity ? activity.time || '' : '';
    $('#activity-duration').value = activity ? activity.duration || '' : '';
    $('#activity-repeat').value = activity ? activity.repeat || 'none' : 'none';
    $('#activity-note').value = activity ? activity.note || '' : '';
    updateCategoryOptions(activity ? activity.habitId : state.habits[0]?.id);
    $('#activity-dialog-title').textContent = activity ? 'Edit activity' : 'Add an activity';
    $('#activity-submit').textContent = activity ? 'Save changes' : 'Add to my day';
    $('#activity-delete').hidden = !activity;
    if (activityDialog.showModal) activityDialog.showModal(); else activityDialog.setAttribute('open', '');
  }

  function closeDialog(dialog) {
    if (dialog.close) dialog.close(); else dialog.removeAttribute('open');
  }
  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeDialog(dialog);
    });
  });
  document.querySelectorAll('.dialog-close,.dialog-cancel').forEach((button) => button.addEventListener('click', () => closeDialog(button.closest('dialog'))));
  $('#add-open').addEventListener('click', () => openActivityDialog());
  document.querySelectorAll('[data-open-add]').forEach((button) => button.addEventListener('click', () => openActivityDialog()));
  $('#seed-starter')?.addEventListener('click', () => {
    const date = selectedDate();
    const mkId = (prefix) => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    const starterBlocks = [
      { id: mkId('act'), title: 'Focused study or deep work block', habitId: habitById('discipline')?.id || state.habits[0]?.id || '', time: '08:00', duration: '60', repeat: 'none', note: 'Start at the scheduled hour regardless of mood.', date, statusByDate: {} },
      { id: mkId('act'), title: 'Same-day homework & revision', habitId: habitById('learning')?.id || state.habits[0]?.id || '', time: '13:00', duration: '45', repeat: 'none', note: 'Review what was covered today before moving on.', date, statusByDate: {} },
      { id: mkId('act'), title: 'Exercise & rest block', habitId: habitById('timetable')?.id || state.habits[0]?.id || '', time: '18:00', duration: '30', repeat: 'none', note: 'Keep movement and recovery inside the timetable.', date, statusByDate: {} },
      { id: mkId('act'), title: 'Evening diary & self-report', habitId: habitById('diary')?.id || state.habits[0]?.id || '', time: '21:00', duration: '15', repeat: 'none', note: 'Record what happened honestly; adjust tomorrow if needed.', date, statusByDate: {} }
    ];
    state.activities.push(...starterBlocks);
    persist();
    starterBlocks.forEach(syncActivity);
    render();
    showToast('Loaded 4 editable starter blocks.');
  });
  $('#activity-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const title = $('#activity-title').value.trim();
    if (!title) { $('#activity-title').focus(); return; }
    const id = $('#activity-id').value;
    const previous = state.activities.find((item) => item.id === id);
    const activity = {
      id: id || (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `activity-${Date.now()}`),
      title,
      habitId: $('#activity-category').value,
      time: $('#activity-time').value,
      duration: $('#activity-duration').value,
      repeat: $('#activity-repeat').value,
      note: $('#activity-note').value.trim(),
      date: previous ? previous.date : selectedDate(),
      statusByDate: previous?.statusByDate || {}
    };
    if (previous) Object.assign(previous, activity); else state.activities.push(activity);
    persist(); syncActivity(activity); closeDialog(activityDialog); render(); showToast(previous ? 'Activity updated.' : 'Added to your day.');
  });
  $('#activity-delete').addEventListener('click', () => {
    const id = $('#activity-id').value;
    state.activities = state.activities.filter((item) => item.id !== id);
    persist();
    if (currentUser) apiRequest(`/api/activities/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
    closeDialog(activityDialog); render(); showToast('Activity removed.');
  });

  const habitDialog = $('#habit-dialog');
  const habitManageDialog = $('#habit-manage-dialog');
  function openHabitDialog(id) {
    const habit = state.habits.find((item) => item.id === id);
    $('#habit-form').reset();
    $('#habit-id').value = habit ? habit.id : '';
    $('#habit-title').value = habit ? habit.name : '';
    $('#habit-color').value = habit ? habit.color : 'sage';
    $('#habit-dialog-title').textContent = habit ? 'Edit a habit' : 'Add a habit';
    $('#habit-submit').textContent = habit ? 'Save changes' : 'Add habit';
    $('#habit-delete').hidden = !habit;
    if (habitDialog.showModal) habitDialog.showModal(); else habitDialog.setAttribute('open', '');
  }
  $('#habit-open')?.addEventListener('click', () => openHabitDialog());
  document.querySelectorAll('[data-open-habit]').forEach((button) => button.addEventListener('click', () => {
    closeDialog(habitManageDialog);
    openHabitDialog();
  }));
  $('#habit-manage-open').addEventListener('click', () => {
    renderHabitManager();
    if (habitManageDialog.showModal) habitManageDialog.showModal(); else habitManageDialog.setAttribute('open', '');
  });
  $('#habit-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = $('#habit-title').value.trim();
    if (!name) return;
    const id = $('#habit-id').value;
    const habit = state.habits.find((item) => item.id === id);
    if (habit) Object.assign(habit, { name, color: $('#habit-color').value });
    else state.habits.push({ id: globalThis.crypto?.randomUUID ? crypto.randomUUID() : `habit-${Date.now()}`, name, color: $('#habit-color').value });
    persist(); syncHabits(); closeDialog(habitDialog); render(); showToast(habit ? 'Habit updated.' : 'Your habit is ready.');
  });
  $('#habit-delete').addEventListener('click', () => {
    const id = $('#habit-id').value;
    const habit = habitById(id);
    if (!habit || !window.confirm(`Remove “${habit.name}”? Activities will remain in your records without this habit label.`)) return;
    state.habits = state.habits.filter((item) => item.id !== id);
    if (filterHabit === id) filterHabit = '';
    persist(); syncHabits(); closeDialog(habitDialog); render(); showToast('Habit removed. Your activities remain.');
  });

  const authDialog = $('#auth-dialog');
  let authMode = 'login';
  function setAuthMode(mode) {
    authMode = mode;
    const isReg = mode === 'register';
    $('#auth-dialog-title').textContent = isReg ? 'Create your Steadpage account' : 'Sign in to Steadpage';
    $('#auth-name-wrap').hidden = !isReg;
    $('#auth-submit').textContent = isReg ? 'Create account' : 'Sign in';
    $('#auth-mode-toggle').textContent = isReg ? 'I already have an account' : 'Create an account';
    $('#auth-password').setAttribute('autocomplete', isReg ? 'new-password' : 'current-password');
    $('#auth-error').hidden = true;
  }
  $('#account-open')?.addEventListener('click', () => {
    if (currentUser) {
      syncAccountUI();
      if (settingsDialog.showModal) settingsDialog.showModal(); else settingsDialog.setAttribute('open', '');
      return;
    }
    setAuthMode('login');
    if ($('#auth-offline-note')) $('#auth-offline-note').hidden = serverAvailable;
    if (authDialog.showModal) authDialog.showModal(); else authDialog.setAttribute('open', '');
  });
  $('#auth-toggle-pw')?.addEventListener('click', () => {
    const pw = $('#auth-password');
    const btn = $('#auth-toggle-pw');
    const show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Hide' : 'Show';
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });
  $('#reminder-mark-done')?.addEventListener('click', () => {
    if (!activeReminder) {
      hideReminderBanner();
      return;
    }
    const act = state.activities.find((item) => item.id === activeReminder.id);
    if (act) {
      act.statusByDate = act.statusByDate || {};
      act.statusByDate[activeReminder.date] = 'done';
      persist();
      syncStatus(act.id, activeReminder.date, 'done');
      render();
      showToast('Marked done.');
    } else {
      showToast('Sample reminder cleared.');
    }
    hideReminderBanner();
  });
  $('#reminder-dismiss')?.addEventListener('click', () => {
    hideReminderBanner();
    showToast('Reminder dismissed.');
  });
  $('#auth-mode-toggle')?.addEventListener('click', () => setAuthMode(authMode === 'login' ? 'register' : 'login'));
  $('#auth-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errEl = $('#auth-error');
    errEl.hidden = true;
    const email = $('#auth-email').value.trim();
    const password = $('#auth-password').value;
    const displayName = $('#auth-name').value.trim();
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    try {
      const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email, password, displayName, timezone })
      });
      if (authMode === 'register' && (state.activities.length || Object.keys(state.journal).length || Object.keys(state.dayNotes).length)) {
        if (window.confirm('Import your current local browser activities and journal pages into your new account?')) {
          await apiRequest('/api/workspace/import', {
            method: 'POST',
            body: JSON.stringify({
              habits: state.habits,
              activities: state.activities,
              dayNotes: state.dayNotes,
              weekNotes: state.weekNotes,
              journal: state.journal
            })
          });
        }
      }
      const ws = await apiRequest('/api/workspace');
      closeDialog(authDialog);
      applyWorkspace(ws);
      showToast(authMode === 'register' ? 'Account created and synced.' : 'Signed in.');
    } catch (err) {
      errEl.textContent = err.message || 'Could not sign in. Make sure the Steadpage server is running.';
      errEl.hidden = false;
    }
  });

  const settingsDialog = $('#settings-dialog');
  $('#settings-open').addEventListener('click', () => {
    syncAccountUI();
    updateNotificationStatus();
    if (settingsDialog.showModal) settingsDialog.showModal(); else settingsDialog.setAttribute('open', '');
  });
  $('#setting-reminders')?.addEventListener('change', async () => {
    if ($('#setting-reminders').checked && 'Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch {}
    }
    updateNotificationStatus();
  });
  $('#test-reminder-btn')?.addEventListener('click', () => {
    const now = new Date();
    const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const sample = countActivities(today).find((a) => statusFor(a, today) === 'planned');
    closeDialog(settingsDialog);
    showReminderBanner({
      id: sample ? sample.id : '',
      title: sample ? sample.title : 'Sample timetable block',
      time: sample?.time || nowTime,
      date: today
    });
    showToast('Reminder pop-up triggered.');
  });
  $('#settings-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const prefs = {
      timezone: $('#setting-timezone').value.trim() || 'UTC',
      mentorOptIn: $('#setting-mentor-opt-in').checked,
      includeJournalInReview: $('#setting-include-journal').checked,
      remindersEnabled: $('#setting-reminders').checked,
      quietHoursStart: $('#setting-quiet-start').value || '22:00',
      quietHoursEnd: $('#setting-quiet-end').value || '07:00'
    };
    if (!currentUser) {
      state.settings = prefs;
      persist();
      syncAccountUI();
      render();
      startReminderLoop();
      closeDialog(settingsDialog);
      showToast('Preferences saved on this device.');
      return;
    }
    try {
      const res = await apiRequest('/api/account/settings', {
        method: 'PUT',
        body: JSON.stringify(prefs)
      });
      currentUser = res.user;
      syncAccountUI();
      render();
      startReminderLoop();
      closeDialog(settingsDialog);
      showToast('Preferences saved.');
    } catch (err) {
      showToast(err.message || 'Could not save preferences.');
    }
  });
  $('#sign-out-btn')?.addEventListener('click', async () => {
    try { await apiRequest('/api/auth/logout', { method: 'POST' }); } catch {}
    currentUser = null;
    clearInterval(reminderTimer);
    const local = safeRead();
    state.habits = local?.habits || DEFAULT_HABITS.map((habit) => ({ ...habit }));
    state.activities = local?.activities || [];
    state.dayNotes = local?.dayNotes || {};
    state.weekNotes = local?.weekNotes || {};
    state.journal = local?.journal || {};
    syncAccountUI();
    closeDialog(settingsDialog);
    render();
    showToast('Signed out.');
  });
  $('#delete-account-btn')?.addEventListener('click', async () => {
    if (!currentUser) return;
    if (!window.confirm('Permanently delete your Steadpage account and all saved activities, notes, and journal pages? This cannot be undone.')) return;
    try {
      await apiRequest('/api/account', { method: 'DELETE' });
      currentUser = null;
      clearInterval(reminderTimer);
      state.habits = DEFAULT_HABITS.map((habit) => ({ ...habit }));
      state.activities = [];
      state.dayNotes = {};
      state.weekNotes = {};
      state.journal = {};
      syncAccountUI();
      closeDialog(settingsDialog);
      render();
      showToast('Account deleted.');
    } catch (err) {
      showToast(err.message || 'Could not delete account.');
    }
  });
  $('#export-data').addEventListener('click', async () => {
    let payload = { exportedAt: new Date().toISOString(), habits: state.habits, activities: state.activities, dayNotes: state.dayNotes, weekNotes: state.weekNotes, journal: state.journal };
    if (currentUser) {
      try { payload = await apiRequest('/api/account/export'); } catch {}
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `steadpage-data-${today}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Your data has been downloaded.');
  });
  $('#import-data')?.addEventListener('click', () => $('#import-file')?.click());
  $('#import-file')?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object') throw new Error('Invalid backup file.');
      if (!window.confirm('Replace your current workspace data with this backup file?')) return;
      state.habits = Array.isArray(parsed.habits) && parsed.habits.length ? parsed.habits : DEFAULT_HABITS.map((habit) => ({ ...habit }));
      state.activities = Array.isArray(parsed.activities) ? parsed.activities : [];
      state.dayNotes = parsed.dayNotes && typeof parsed.dayNotes === 'object' ? parsed.dayNotes : {};
      state.weekNotes = parsed.weekNotes && typeof parsed.weekNotes === 'object' ? parsed.weekNotes : {};
      state.journal = parsed.journal && typeof parsed.journal === 'object' ? parsed.journal : {};
      persist();
      if (currentUser) {
        await apiRequest('/api/workspace/import', {
          method: 'POST',
          body: JSON.stringify({
            habits: state.habits,
            activities: state.activities,
            dayNotes: state.dayNotes,
            weekNotes: state.weekNotes,
            journal: state.journal
          })
        });
      }
      closeDialog(settingsDialog);
      render();
      showToast('Backup imported.');
    } catch {
      showToast('Could not import this file. Please choose a valid Steadpage JSON backup.');
    } finally {
      event.target.value = '';
    }
  });
  $('#reset-data').addEventListener('click', () => {
    if (!window.confirm('Clear all local Steadpage activities, journal pages, and notes from this browser? This cannot be undone.')) return;
    state.habits = DEFAULT_HABITS.map((habit) => ({ ...habit }));
    state.activities = [];
    state.dayNotes = {};
    state.weekNotes = {};
    state.journal = {};
    persist(); closeDialog(settingsDialog); render(); showToast('Local data cleared.');
  });
  dateInput.addEventListener('change', render);
  $('#date-prev')?.addEventListener('click', () => { dateInput.value = changeIsoDate(selectedDate(), -1); render(); });
  $('#date-next')?.addEventListener('click', () => { dateInput.value = changeIsoDate(selectedDate(), 1); render(); });
  $('#date-today')?.addEventListener('click', () => { dateInput.value = today; render(); });
  $('#filter-clear')?.addEventListener('click', () => { filterHabit = ''; render(); });
  $('#quick-add-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = $('#quick-add-input');
    const title = input.value.trim();
    if (!title) { input.focus(); return; }
    const activity = {
      id: globalThis.crypto?.randomUUID ? crypto.randomUUID() : `activity-${Date.now()}`,
      title,
      habitId: filterHabit || state.habits[0]?.id || '',
      time: '',
      duration: '',
      repeat: 'none',
      note: '',
      date: selectedDate(),
      statusByDate: {}
    };
    state.activities.push(activity);
    input.value = '';
    persist();
    syncActivity(activity);
    render();
    showToast('Added to your day.');
  });
  reviewInput.addEventListener('change', renderWeeklyReview);
  journalInput?.addEventListener('change', renderJournal);
  $('#journal-prev')?.addEventListener('click', () => { if (!journalInput) return; journalInput.value = changeIsoDate(journalInput.value || today, -1); renderJournal(); });
  $('#journal-next')?.addEventListener('click', () => { if (!journalInput) return; journalInput.value = changeIsoDate(journalInput.value || today, 1); renderJournal(); });
  $('#journal-today')?.addEventListener('click', () => { if (!journalInput) return; journalInput.value = today; renderJournal(); });
  $('#journal-search')?.addEventListener('input', renderJournal);
  $('#journal-delete')?.addEventListener('click', () => {
    if (!journalInput) return;
    const date = journalInput.value || today;
    if (!window.confirm(`Delete your journal page for ${prettyDate(date)}?`)) return;
    delete state.journal[date];
    persist();
    if (currentUser) apiRequest(`/api/journal/${date}`, { method: 'DELETE' }).catch(() => {});
    renderJournal();
    showToast('Journal page deleted.');
  });
  let journalSyncTimer;
  const queueJournalSync = (date) => {
    if (!currentUser) return;
    clearTimeout(journalSyncTimer);
    journalSyncTimer = setTimeout(() => {
      const record = state.journal[date] || {};
      apiRequest(`/api/journal/${date}`, {
        method: 'PUT',
        body: JSON.stringify({ mood: record.mood || '', entry: record.entry || '', mirror: record.mirror || '' })
      }).catch(() => showToast('Could not sync journal page.'));
    }, 400);
  };
  $('#journal-entry')?.addEventListener('input', () => {
    if (!journalInput) return;
    const date = journalInput.value || today;
    state.journal[date] = { ...(state.journal[date] || {}), entry: $('#journal-entry').value, updatedAt: new Date().toISOString() };
    persist();
    queueJournalSync(date);
    $('#journal-save-hint').textContent = currentUser ? 'Encrypted & saved to your account' : 'Saved on this device only';
  });
  $('#journal-mirror')?.addEventListener('input', () => {
    if (!journalInput) return;
    const date = journalInput.value || today;
    state.journal[date] = { ...(state.journal[date] || {}), mirror: $('#journal-mirror').value, updatedAt: new Date().toISOString() };
    persist();
    queueJournalSync(date);
    $('#journal-save-hint').textContent = currentUser ? 'Encrypted & saved to your account' : 'Saved on this device only';
  });
  $('#journal-entry')?.addEventListener('blur', renderJournal);
  $('#journal-mirror')?.addEventListener('blur', renderJournal);
  document.querySelectorAll('.mood-chip').forEach((chip) => chip.addEventListener('click', () => {
    if (!journalInput) return;
    const date = journalInput.value || today;
    const current = state.journal[date] || {};
    const nextMood = current.mood === chip.dataset.mood ? '' : chip.dataset.mood;
    state.journal[date] = { ...current, mood: nextMood, updatedAt: new Date().toISOString() };
    persist();
    queueJournalSync(date);
    renderJournal();
  }));
  let dayNoteTimer;
  $('#day-note').addEventListener('input', () => {
    const date = selectedDate();
    state.dayNotes[date] = $('#day-note').value;
    persist();
    if (currentUser) {
      clearTimeout(dayNoteTimer);
      dayNoteTimer = setTimeout(() => {
        apiRequest(`/api/notes/day/${date}`, { method: 'PUT', body: JSON.stringify({ content: state.dayNotes[date] }) }).catch(() => {});
      }, 400);
    }
    $('#note-save-hint').textContent = currentUser ? 'Saved to your account' : 'Saved on this device';
  });
  let weekNoteTimer;
  $('#week-note').addEventListener('input', () => {
    const date = reviewInput.value || today;
    state.weekNotes[date] = $('#week-note').value;
    persist();
    if (currentUser) {
      clearTimeout(weekNoteTimer);
      weekNoteTimer = setTimeout(() => {
        apiRequest(`/api/notes/week/${date}`, { method: 'PUT', body: JSON.stringify({ content: state.weekNotes[date] }) }).catch(() => {});
      }, 400);
    }
    $('#week-note-hint').textContent = currentUser ? 'Saved to your account' : 'Saved on this device';
  });
  document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => {
    const view = button.dataset.view;
    $('#today-view').hidden = view !== 'today';
    $('#journal-view').hidden = view !== 'journal';
    $('#review-view').hidden = view !== 'review';
    document.querySelectorAll('[data-view]').forEach((item) => item.classList.toggle('is-active', item.dataset.view === view));
    if (view === 'journal') renderJournal();
  }));
  document.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) return;
    if (event.key === '/') {
      event.preventDefault();
      $('#today-view').hidden = false;
      $('#journal-view').hidden = true;
      $('#review-view').hidden = true;
      document.querySelectorAll('[data-view]').forEach((item) => item.classList.toggle('is-active', item.dataset.view === 'today'));
      $('#quick-add-input')?.focus();
    } else if (event.key === 'j' || event.key === 'p' || event.key === 'r') {
      const targetView = event.key === 'j' ? 'journal' : event.key === 'r' ? 'review' : 'today';
      document.querySelector(`[data-view="${targetView}"]`)?.click();
    }
  });
  let deferredInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    const btn = $('#install-app-btn');
    if (btn) btn.hidden = false;
  });
  $('#install-app-btn')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice.catch(() => {});
    deferredInstallPrompt = null;
    $('#install-app-btn').hidden = true;
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  syncAccountUI();
  render();
  startReminderLoop();
  apiRequest('/api/health')
    .then((res) => {
      serverAvailable = Boolean(res && res.ok);
      syncAccountUI();
      if (!serverAvailable) return;
      return apiRequest('/api/workspace').then(applyWorkspace).catch(() => {
        const authParam = new URLSearchParams(window.location.search).get('auth');
        if (authParam === 'login' || authParam === 'register') {
          setAuthMode(authParam);
          if ($('#auth-offline-note')) $('#auth-offline-note').hidden = true;
          if (authDialog.showModal) authDialog.showModal(); else authDialog.setAttribute('open', '');
        }
      });
    })
    .catch(() => {
      serverAvailable = false;
      syncAccountUI();
    });
})();
