import { lazy, Suspense, useCallback, useState } from 'react';
import { searchDestinations } from '../api/tripApi';
import { useRemoteData } from '../hooks/useRemoteData';
import './destinationLocation.css';

const LocationMap = lazy(() => import('./LocationMap'));

function hasPin(place) {
  return Number.isFinite(place?.latitude) && Math.abs(place.latitude) <= 90 &&
    Number.isFinite(place?.longitude) && Math.abs(place.longitude) <= 180;
}

function MapPreview({ pin, onPick }) {
  return (
    <>
      <Suspense fallback={<span role="status">Loading map…</span>}>
        <LocationMap pin={pin} onPick={onPick} />
      </Suspense>
      {pin && (
        <div className="location-row">
          <div>
            {pin.address && <div>{pin.address}</div>}
            <span>{pin.latitude.toFixed(6)}, {pin.longitude.toFixed(6)}</span>
          </div>
          <a
            href={`https://www.openstreetmap.org/?mlat=${pin.latitude}&mlon=${pin.longitude}#map=15/${pin.latitude}/${pin.longitude}`}
            target="_blank" rel="noopener noreferrer"
          >
            Open in OpenStreetMap ↗
          </a>
        </div>
      )}
    </>
  );
}

function Matches({ places, onChoose }) {
  return (
    <div className="location-matches">
      <span>Choose a location to preview it on the map.</span>
      {places.map((place, index) => (
        <button type="button" key={index} onClick={() => onChoose(place)}>
          {place.address}
        </button>
      ))}
      <small>© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> via Photon</small>
    </div>
  );
}

// Parent forms reset this component by destination name so a late search can never move a new pin.
export function DestinationPicker({ name, country = 'Bangladesh', pin, onChange }) {
  const [showMap, setShowMap] = useState(hasPin(pin));
  const [search, setSearch] = useState(false);
  const lookup = useCallback(() => searchDestinations(name, country), [name, country]);
  const { data, error, loading, refresh } = useRemoteData(search ? lookup : null);

  function choose(place) {
    setSearch(false);
    setShowMap(true);
    onChange({ latitude: place.latitude, longitude: place.longitude, address: place.address });
  }

  return (
    <fieldset className="details-fieldset destination-location">
      <legend>Destination map (optional)</legend>
      <div className="location-content">
        <span>{name.trim() ? `Add a public pin for ${name.trim()}. Keep meeting points private.` : 'Select a destination to add a map pin.'}</span>
        <div className="location-row">
          <button
            type="button" className="nav-btn" disabled={!name.trim() || loading}
            onClick={() => { setSearch(true); refresh(); }}
          >
            {loading ? 'Searching…' : 'Find on map'}
          </button>
          {!showMap && (
            <button type="button" className="nav-btn" disabled={!name.trim()} onClick={() => {
              setSearch(false);
              setShowMap(true);
            }}>
              Place pin manually
            </button>
          )}
          {hasPin(pin) && (
            <button type="button" className="nav-btn" onClick={() => {
              onChange(null);
              setSearch(false);
              setShowMap(false);
            }}>
              Remove pin
            </button>
          )}
        </div>
        {search && !loading && (error || data?.length === 0) && (
          <span role="status">{error || 'No matching places found.'} You can place a pin manually or save without one.</span>
        )}
        {search && !loading && !error && data?.length > 0 && (
          <Matches places={data} onChoose={choose} />
        )}
        {showMap && (
          <>
            <span>Click the map to set the pin, or pan and use the map center.</span>
            <MapPreview pin={hasPin(pin) ? pin : null} onPick={choose} />
          </>
        )}
      </div>
    </fieldset>
  );
}

function ApproximateLocation({ name, country = 'Bangladesh' }) {
  const lookup = useCallback(() => searchDestinations(name, country), [name, country]);
  const { data, error, loading, refresh } = useRemoteData(lookup);
  const [selected, setSelected] = useState(null);
  if (loading) return <span role="status">Finding {name}…</span>;
  if (error || !data?.length) {
    return (
      <div className="location-row">
        <span role="status">{error || 'No matching location found.'} The host has not added a pin.</span>
        {error && <button className="nav-btn" type="button" onClick={refresh}>Retry</button>}
        <a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent([name, country].join(', '))}`} target="_blank" rel="noopener noreferrer">
          Search OpenStreetMap ↗
        </a>
      </div>
    );
  }
  const matches = data.filter((place) => place.name.toLowerCase() === name.toLowerCase());
  const pin = selected || (matches.length === 1 ? matches[0] : null);
  return (
    <>
      <span>Approximate location only. The host has not added a pin.</span>
      {pin ? <MapPreview pin={pin} /> : <Matches places={data} onChoose={setSelected} />}
      {selected && data.length > 1 && (
        <button type="button" className="nav-btn" onClick={() => setSelected(null)}>
          View other matches
        </button>
      )}
    </>
  );
}

export default function DestinationLocation({ destination }) {
  return (
    <section className="detail-card destination-location">
      <h2>Destination Map</h2>
      <div className="location-content">
        {hasPin(destination) ? <MapPreview pin={destination} /> : (
          <ApproximateLocation key={JSON.stringify([destination.name, destination.country])} {...destination} />
        )}
      </div>
    </section>
  );
}
