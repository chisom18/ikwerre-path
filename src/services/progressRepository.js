const PROGRESS_KEY = 'ikwerre_path_v5';

let hasAccountSession = false;
let progressSaveQueue = Promise.resolve();

function reportError(message) {
  window.dispatchEvent(
    new CustomEvent('app:service-error', { detail: { message } })
  );
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  if (response.status === 204) return null;
  const payload = await response.json();
  if (!response.ok) {
    const error = new Error(payload.error || `Request failed (${response.status}).`);
    error.code = payload.code;
    throw error;
  }
  return payload;
}

export function setAccountSession(active) {
  hasAccountSession = active;
}

export async function restoreSession() {
  try {
    const result = await request('/api/auth/me');
    hasAccountSession = true;
    return result.user;
  } catch (error) {
    if (error.message === 'Please sign in to continue.') {
      hasAccountSession = false;
      return null;
    }
    throw error;
  }
}

export async function signUpAccount({ name, email, password, emailRemindersEnabled }) {
  const result = await request('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ name, email, password, emailRemindersEnabled }),
  });
  return result;
}

export async function signInAccount({ email, password }) {
  const result = await request('/api/auth/signin', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  hasAccountSession = true;
  return result.user;
}

export async function verifyEmailAddress(token) {
  const result = await request('/api/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
  hasAccountSession = true;
  return result.user;
}

export async function resendVerificationEmail(email) {
  return request('/api/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function requestPasswordReset(email) {
  return request('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function resetAccountPassword({ token, password }) {
  return request('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

export async function changeAccountPassword({ currentPassword, newPassword }) {
  const result = await request('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  return result.user;
}

export async function signOutAccount() {
  await request('/api/auth/signout', { method: 'POST' });
  hasAccountSession = false;
}

export function loadProgress() {
  try {
    const stored = localStorage.getItem(PROGRESS_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch (error) {
    console.error('Could not read learning progress from browser storage.', error);
    return {};
  }
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch (error) {
    console.error('Could not save learning progress to browser storage.', error);
    reportError('Learning progress could not be saved on this device.');
  }

  if (!hasAccountSession) return Promise.resolve();
  const snapshot = JSON.stringify(progress);
  progressSaveQueue = progressSaveQueue
    .catch(() => {})
    .then(() =>
      request('/api/progress', {
        method: 'PUT',
        body: JSON.stringify({ progress: JSON.parse(snapshot) }),
      })
    )
    .catch((error) => {
      console.error('Could not sync learning progress with the account.', error);
      reportError(error.message || 'Learning progress could not sync with your account.');
    });
  return progressSaveQueue;
}

export async function loadAccountProgress() {
  const result = await request('/api/progress');
  return result.progress;
}

export async function uploadAccountProgress(progress) {
  await request('/api/progress', {
    method: 'PUT',
    body: JSON.stringify({ progress }),
  });
}

export async function startPremiumCheckout() {
  const result = await request('/api/billing/checkout', { method: 'POST' });
  return result.authorizationUrl;
}

export async function verifyPremiumPayment(reference) {
  return request('/api/billing/verify', {
    method: 'POST',
    body: JSON.stringify({ reference }),
  });
}

export async function cancelPremiumSubscription() {
  return request('/api/billing/cancel', { method: 'POST' });
}

export async function updateEmailReminderPreference(enabled) {
  const result = await request('/api/reminders/preferences', {
    method: 'PUT',
    body: JSON.stringify({ enabled }),
  });
  return result.user;
}

export async function loadAdminSummary() {
  return request('/api/admin/summary');
}

export async function loadAdminVoiceReview() {
  return request('/api/admin/voice-review');
}

/* ===== PUBLIC: COURSE UNITS & WORDS ===== */

export async function loadCourseUnits() {
  return request('/api/course-units');
}

export async function loadCourseWords(unitId) {
  const url = unitId !== undefined ? `/api/course-words?unitId=${unitId}` : '/api/course-words';
  return request(url);
}

/* ===== ADMIN: COURSE UNITS ===== */

export async function loadAdminUnits() {
  return request('/api/admin/course-units');
}

export async function saveAdminUnit({ title, sortOrder }) {
  return request('/api/admin/course-units', {
    method: 'POST',
    body: JSON.stringify({ title, sortOrder }),
  });
}

export async function updateAdminUnit(id, { title, sortOrder }) {
  return request(`/api/admin/course-units/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ title, sortOrder }),
  });
}

export async function deleteAdminUnit(id) {
  return request(`/api/admin/course-units/${id}`, { method: 'DELETE' });
}

/* ===== ADMIN: COURSE WORDS ===== */

export async function loadAdminWords(unitId) {
  const url = unitId !== undefined
    ? `/api/admin/course-words?unitId=${unitId}`
    : '/api/admin/course-words';
  return request(url);
}

export async function saveAdminWord({ unitId, ikwerre, english, sortOrder }) {
  return request('/api/admin/course-words', {
    method: 'POST',
    body: JSON.stringify({ unitId, ikwerre, english, sortOrder }),
  });
}

export async function updateAdminWord(id, { unitId, ikwerre, english, sortOrder }) {
  return request(`/api/admin/course-words/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ unitId, ikwerre, english, sortOrder }),
  });
}

export async function deleteAdminWord(id) {
  return request(`/api/admin/course-words/${id}`, { method: 'DELETE' });
}

/* ===== ADMIN: HISTORY CHAPTERS ===== */

export async function loadAdminHistoryChapters() {
  return request('/api/admin/history-chapters');
}

export async function saveAdminHistoryChapter({ chapterNumber, title, period }) {
  return request('/api/admin/history-chapters', {
    method: 'POST',
    body: JSON.stringify({ chapterNumber, title, period }),
  });
}

export async function updateAdminHistoryChapter(id, { chapterNumber, title, period }) {
  return request(`/api/admin/history-chapters/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ chapterNumber, title, period }),
  });
}

export async function deleteAdminHistoryChapter(id) {
  return request(`/api/admin/history-chapters/${id}`, { method: 'DELETE' });
}

/* ===== ADMIN: HISTORY CONTENT ===== */

export async function loadAdminHistoryContent(chapterId) {
  return request(`/api/admin/history-content?chapterId=${chapterId}`);
}

export async function saveAdminHistoryContent({ chapterId, paragraphIndex, content }) {
  return request('/api/admin/history-content', {
    method: 'POST',
    body: JSON.stringify({ chapterId, paragraphIndex, content }),
  });
}

export async function updateAdminHistoryContent(id, { chapterId, paragraphIndex, content }) {
  return request(`/api/admin/history-content/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ chapterId, paragraphIndex, content }),
  });
}

export async function deleteAdminHistoryContent(id) {
  return request(`/api/admin/history-content/${id}`, { method: 'DELETE' });
}

/* ===== ADMIN: STORIES ===== */

export async function loadAdminStories() {
  return request('/api/admin/stories');
}

export async function saveAdminStory({ titleEnglish, titleIkwerre, summary, moralLesson }) {
  return request('/api/admin/stories', {
    method: 'POST',
    body: JSON.stringify({ titleEnglish, titleIkwerre, summary, moralLesson }),
  });
}

export async function updateAdminStory(id, { titleEnglish, titleIkwerre, summary, moralLesson }) {
  return request(`/api/admin/stories/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ titleEnglish, titleIkwerre, summary, moralLesson }),
  });
}

export async function deleteAdminStory(id) {
  return request(`/api/admin/stories/${id}`, { method: 'DELETE' });
}

/* ===== ADMIN: STORY PARAGRAPHS ===== */

export async function loadAdminStoryParagraphs(storyId) {
  return request(`/api/admin/story-paragraphs?storyId=${storyId}`);
}

export async function saveAdminStoryParagraph({ storyId, paragraphIndex, speaker, ikwerre, english }) {
  return request('/api/admin/story-paragraphs', {
    method: 'POST',
    body: JSON.stringify({ storyId, paragraphIndex, speaker, ikwerre, english }),
  });
}

export async function updateAdminStoryParagraph(id, { storyId, paragraphIndex, speaker, ikwerre, english }) {
  return request(`/api/admin/story-paragraphs/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ storyId, paragraphIndex, speaker, ikwerre, english }),
  });
}

export async function deleteAdminStoryParagraph(id) {
  return request(`/api/admin/story-paragraphs/${id}`, { method: 'DELETE' });
}

/* ===== ADMIN: PROVERBS ===== */

export async function loadAdminProverbs() {
  return request('/api/admin/proverbs');
}

export async function saveAdminProverb({ ikwerre, english, meaning, theme }) {
  return request('/api/admin/proverbs', {
    method: 'POST',
    body: JSON.stringify({ ikwerre, english, meaning, theme }),
  });
}

export async function updateAdminProverb(id, { ikwerre, english, meaning, theme }) {
  return request(`/api/admin/proverbs/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ ikwerre, english, meaning, theme }),
  });
}

export async function deleteAdminProverb(id) {
  return request(`/api/admin/proverbs/${id}`, { method: 'DELETE' });
}
