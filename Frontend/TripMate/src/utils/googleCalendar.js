// One-way "Add to Google Calendar" helper (Member 4 - F14).
// Uses Google Identity Services to get a short-lived access token for the calendar.events scope only.
// It does not touch Firebase login, and nothing is stored in the browser.
const GIS_SRC = 'https://accounts.google.com/gsi/client';
const SCOPE = 'https://www.googleapis.com/auth/calendar.events';

export const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

function loadGisScript() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.querySelector(`script[src="${GIS_SRC}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener(
      'error',
      () => reject(new Error('Could not load Google sign-in. Check your internet connection.')),
      { once: true }
    );
  });
}

export async function requestCalendarAccessToken() {
  if (!googleClientId) {
    throw new Error(
      'Google Calendar is not configured yet. Add VITE_GOOGLE_CLIENT_ID to Frontend/TripMate/.env and restart the dev server.'
    );
  }
  await loadGisScript();

  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: googleClientId,
      scope: SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error('Google Calendar permission was not granted.'));
          return;
        }
        resolve(response.access_token);
      },
      error_callback: (err) => {
        reject(
          new Error(
            err?.type === 'popup_closed'
              ? 'The Google permission window was closed before finishing.'
              : 'Could not open the Google permission window. Please allow pop-ups and try again.'
          )
        );
      },
    });
    client.requestAccessToken();
  });
}
