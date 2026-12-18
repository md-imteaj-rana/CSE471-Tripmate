export function cleanText(value) {
  return typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/gu, ' ') : '';
}

export function validCoordinates(latitude, longitude) {
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) && Math.abs(longitude) <= 180;
}

// Accept the original name-only payloads. An explicit null pair removes a pin.
export function buildDestination(input, previous) {
  const name = cleanText(typeof input === 'string' ? input : input?.name);
  if (!name) return { error: 'A destination name is required.' };

  const country = cleanText(input?.country) || previous?.country || 'Bangladesh';
  const destination = { name, country };
  const { latitude, longitude, address } = input;
  if (latitude === undefined && longitude === undefined) {
    // Older clients send the name on every edit. Retain a pin only for the same place.
    if (previous && name === cleanText(previous.name) && country === previous.country &&
        validCoordinates(previous.latitude, previous.longitude)) {
      destination.latitude = previous.latitude;
      destination.longitude = previous.longitude;
      destination.address = previous.address;
    }
  } else if (latitude !== null || longitude !== null) {
    if (!validCoordinates(latitude, longitude)) {
      return { error: 'Provide both latitude (−90 to 90) and longitude (−180 to 180) as numbers.' };
    }
    destination.latitude = latitude;
    destination.longitude = longitude;
    const label = cleanText(address);
    if (label.length > 500) return { error: 'Destination address exceeds 500 characters.' };
    if (label) destination.address = label;
  }
  return { destination };
}
