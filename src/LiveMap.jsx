import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { STALE_AFTER, updatedText } from './time.js';

// `people` are those with a position: { user_id, display_name, lat, lng, accuracy, recorded_at }
export default function LiveMap({ people, myId }) {
  const box = useRef(null);
  const map = useRef(null);
  const markers = useRef(new Map());
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    map.current = L.map(box.current);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    showEveryone();
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      clearInterval(timer);
      map.current.remove();
      markers.current.clear();
    };
  }, []);

  useEffect(() => {
    setNow(Date.now());
  }, [people]);

  useEffect(() => {
    const shown = new Set(people.map((p) => p.user_id));
    for (const [id, { pin, circle }] of markers.current) {
      if (shown.has(id)) continue;
      pin.remove();
      circle.remove();
      markers.current.delete(id);
    }
    for (const p of people) {
      let marker = markers.current.get(p.user_id);
      if (!marker) {
        const label = document.createElement('span');
        marker = {
          label,
          pin: L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'pin', html: label, iconSize: [0, 0] }), keyboard: false }).addTo(map.current),
          circle: L.circle([p.lat, p.lng], { radius: 0, weight: 1, color: '#12343b', fillOpacity: 0.08, interactive: false }).addTo(map.current),
        };
        markers.current.set(p.user_id, marker);
      }
      marker.label.textContent = p.user_id === myId ? 'You' : p.display_name; // textContent: names are never read as HTML
      marker.label.className = now - new Date(p.recorded_at) > STALE_AFTER ? 'old' : '';
      marker.pin.setLatLng([p.lat, p.lng]);
      marker.circle.setLatLng([p.lat, p.lng]).setRadius(p.accuracy ?? 0);
    }
  }, [people, now, myId]);

  function showEveryone() {
    map.current.fitBounds(L.latLngBounds(people.map((p) => [p.lat, p.lng])), { padding: [60, 60], maxZoom: 16 });
  }

  // On a phone the list can push the map off the screen.
  const scrollToMap = () => box.current.scrollIntoView({ block: 'start' });

  return (
    <>
      <div ref={box} className="map" role="region" aria-label="Map of people who are sharing" />
      <ul className="list">
        {people.map((p) => (
          <li key={p.user_id} className="row">
            <span>
              <strong>{p.display_name}</strong>{p.user_id === myId && ' (you)'}
              <small className="block">{updatedText(p.recorded_at, now)}</small>
            </span>
            <button className="link" onClick={() => { map.current.setView([p.lat, p.lng], 16); scrollToMap(); }}>Find on map</button>
          </li>
        ))}
      </ul>
      {people.length > 1 && <button className="button quiet small" onClick={() => { showEveryone(); scrollToMap(); }}>Show everyone</button>}
    </>
  );
}
