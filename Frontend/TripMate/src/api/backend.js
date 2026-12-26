// Vite proxies local development. Static Netlify builds talk directly to Vercel.
export const backendOrigin = import.meta.env.DEV
  ? window.location.origin
  : 'https://tripmate-backend-seven.vercel.app';

export function apiFetch(path, options) {
  return fetch(backendOrigin + path, options);
}
