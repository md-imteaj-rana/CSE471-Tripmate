import mongoose from 'mongoose';
import Trip from '../models/Trip.js';
import { cleanText, validCoordinates } from '../utils/destination.js';
import { forecastWindow, tripForecast } from '../utils/weather.js';
import { getDestinationMatches } from './destinationController.js';

// GET /api/trips/:tripId/weather — Member 1, Module 3, F4
export async function getTripWeather(req, res) {
  const { tripId } = req.params;
  if (!mongoose.isObjectIdOrHexString(tripId)) {
    return res.status(400).json({ success: false, message: 'Invalid trip ID.' });
  }
  const trip = await Trip.findById(tripId).select('hostId status startAt endAt destination').lean();
  if (!trip || (trip.status === 'draft' && req.user.role !== 'admin' &&
      String(trip.hostId) !== String(req.user._id))) {
    return res.status(404).json({ success: false, message: 'Trip not found.' });
  }

  res.set('Cache-Control', 'private, no-store');
  const send = (data) => res.json({ success: true, data });
  if (!Number.isFinite(trip.startAt?.getTime()) || !Number.isFinite(trip.endAt?.getTime()) ||
      trip.endAt < trip.startAt) {
    return res.status(400).json({ success: false, message: 'This trip has invalid dates.' });
  }
  const range = forecastWindow(trip.startAt, trip.endAt);
  if (range.status) return send(range);

  try {
    let location = trip.destination;
    const approximate = !validCoordinates(location?.latitude, location?.longitude);
    if (approximate) {
      // Match the map's automatic fallback. Never guess between similar names.
      const name = cleanText(location?.name);
      const country = cleanText(location?.country) || 'Bangladesh';
      if (!name || name.length > 150 || country.length > 100) return send({ status: 'no_location' });
      const places = await getDestinationMatches(name, country);
      const matches = places.filter((place) => place.name.toLowerCase() === name.toLowerCase());
      if (matches.length !== 1) return send({ status: 'no_location' });
      location = matches[0];
    }
    const forecast = await tripForecast(location, range);
    return send({ ...forecast, approximate });
  } catch {
    res.status(503).json({ success: false, message: 'The destination forecast is temporarily unavailable.' });
  }
}
