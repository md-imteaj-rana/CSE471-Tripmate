import { cleanText, validCoordinates } from '../utils/destination.js';

// A short, bounded cache also shares in-flight lookups across detail page refreshes.
const cache = new Map();

async function findPlaces(name, country) {
  const url = new URL(process.env.PHOTON_SEARCH_URL || 'https://photon.komoot.io/api/');
  url.search = new URLSearchParams({ q: `${name}, ${country}`, lang: 'en', limit: 5 });
  const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error('Search unavailable');
  const { features } = await response.json();
  if (!Array.isArray(features)) throw new Error('Invalid search response');

  const places = [];
  for (const { geometry, properties } of features) {
    if (geometry?.type !== 'Point' || !Array.isArray(geometry.coordinates)) continue;
    // GeoJSON returns longitude first. TripMate and Leaflet use latitude first.
    const [longitude, latitude] = geometry.coordinates;
    if (!validCoordinates(latitude, longitude)) continue;
    const place = cleanText(properties?.name);
    if (!place || cleanText(properties.country).toLowerCase() !== country.toLowerCase()) continue;
    const parts = [place, properties.city, properties.county, properties.state, country];
    const address = [...new Set(parts.map(cleanText).filter(Boolean))].join(', ');
    places.push({ name: place, address, latitude, longitude });
  }
  return places;
}

// Share the map lookup with weather for older trips without a saved pin.
export async function getDestinationMatches(name, country) {
  const key = JSON.stringify([name, country]).toLowerCase();
  let entry = cache.get(key);
  if (!entry || entry.expires <= Date.now()) {
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    entry = { places: findPlaces(name, country), expires: Date.now() + 15 * 60_000 };
    cache.set(key, entry);
  }
  try {
    return await entry.places;
  } catch (error) {
    cache.delete(key);
    throw error;
  }
}

export async function searchDestinations(req, res) {
  const name = cleanText(req.query.q);
  const country = cleanText(req.query.country ?? 'Bangladesh');
  if (!name || name.length > 150 || !country || country.length > 100) {
    return res.status(400).json({ success: false, message: 'Enter a valid destination and country.' });
  }
  try {
    res.json({ success: true, data: await getDestinationMatches(name, country) });
  } catch {
    res.status(503).json({ success: false, message: 'Location search is temporarily unavailable.' });
  }
}
