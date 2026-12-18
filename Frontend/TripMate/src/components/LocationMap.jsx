import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

const pinIcon = L.icon({
  iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow,
  iconSize: [25, 41], iconAnchor: [12, 41], shadowSize: [41, 41],
});

function coordinates(point) {
  const { lat, lng } = point.wrap();
  return { latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) };
}

export default function LocationMap({ pin, onPick }) {
  const container = useRef(null);
  const mapRef = useRef(null);
  const [status, setStatus] = useState('Loading map…');
  const latitude = pin?.latitude;
  const longitude = pin?.longitude;

  useEffect(() => {
    const map = L.map(container.current, {
      scrollWheelZoom: false, minZoom: 2, maxZoom: 19,
      maxBounds: [[-85.0511, -180], [85.0511, 180]],
    });
    mapRef.current = map;
    map.attributionControl.setPrefix(false);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19, noWrap: true,
    })
      .on('loading', () => setStatus('Loading map…'))
      .on('tileerror', () => setStatus('Some map tiles could not load. Check your connection.'))
      .on('load', () => setStatus((current) => current === 'Loading map…' ? '' : current))
      .addTo(map);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      map.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!onPick) return;
    function pick(event) {
      onPick(coordinates(event.latlng));
    }
    map.on('click', pick);
    return () => { map.off('click', pick); };
  }, [onPick]);

  useEffect(() => {
    const map = mapRef.current;
    if (latitude == null || longitude == null) {
      map.setView([23.7, 90.35], 6);
      return;
    }
    const position = [latitude, longitude];
    map.setView(position, Math.max(map.getZoom() || 0, 13), { animate: false });
    const marker = L.marker(position, { icon: pinIcon, alt: 'Trip destination' }).addTo(map);
    return () => { marker.remove(); };
  }, [latitude, longitude]);

  return (
    <>
      <div ref={container} className="location-map" role="region" aria-label="Destination map" />
      {status && <span role="status">{status}</span>}
      {onPick && (
        <button type="button" className="nav-btn" onClick={() => onPick(coordinates(mapRef.current.getCenter()))}>
          Use map center
        </button>
      )}
    </>
  );
}
