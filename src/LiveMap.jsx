import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar.jsx';
import { initialOf } from './people.js';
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
    map.current.on('zoomend', stackBadges);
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
        const pin = makePin();
        marker = {
          ...pin,
          pin: L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'pin', html: pin.root, iconSize: [0, 0] }), keyboard: false }).addTo(map.current),
          circle: L.circle([p.lat, p.lng], { radius: 0, weight: 1, color: p.color, fillOpacity: 0.1, interactive: false }).addTo(map.current),
        };
        markers.current.set(p.user_id, marker);
      }
      // textContent: names are never read as HTML
      marker.name.textContent = p.user_id === myId ? 'You' : p.display_name;
      marker.initial.textContent = initialOf(p.display_name);
      marker.root.style.setProperty('--c', p.color);
      marker.root.classList.toggle('me', p.user_id === myId);
      marker.root.classList.toggle('old', now - new Date(p.recorded_at) > STALE_AFTER);
      marker.pin.setLatLng([p.lat, p.lng]);
      marker.circle.setLatLng([p.lat, p.lng]).setRadius(p.accuracy ?? 0);
    }
    stackBadges();
  }, [people, now, myId]);

  function showEveryone() {
    map.current.fitBounds(L.latLngBounds(people.map((p) => [p.lat, p.lng])), { paddingTopLeft: [75, 110], paddingBottomRight: [75, 35], maxZoom: 16 });
  }

  // When people are close together, lift badges above each other so every name can be read.
  function stackBadges() {
    const placed = [];
    for (const { pin, badge, root } of markers.current.values()) {
      const { x, y } = map.current.latLngToContainerPoint(pin.getLatLng());
      const width = badge.offsetWidth;
      let lift = 0;
      while (placed.some((b) => Math.abs(b.x - x) < (b.width + width) / 2 + 4 && Math.abs(b.y - (y - lift)) < 50)) lift += 50;
      root.style.setProperty('--lift', `${lift}px`);
      placed.push({ x, y: y - lift, width });
    }
  }

  // On a phone the list can push the map off the screen.
  const scrollToMap = () => box.current.scrollIntoView({ block: 'start' });

  return (
    <>
      <div ref={box} className="map" role="region" aria-label="Map of people who are sharing" />
      <ul className="list">
        {people.map((p) => (
          <li key={p.user_id} className="row">
            <span className="person">
              <Avatar name={p.display_name} color={p.color} />
              <span>
                <strong>{p.display_name}</strong>{p.user_id === myId && ' (you)'}
                <small className="block">{updatedText(p.recorded_at, now)}</small>
              </span>
            </span>
            <button className="link" onClick={() => { map.current.setView([p.lat, p.lng], 16); scrollToMap(); }}>Find on map</button>
          </li>
        ))}
      </ul>
      {people.length > 1 && <button className="button quiet small" onClick={() => { showEveryone(); scrollToMap(); }}>Show everyone</button>}
    </>
  );
}

function makePin() {
  const make = (tag, className, ...children) => {
    const element = document.createElement(tag);
    element.className = className;
    element.append(...children);
    return element;
  };
  const initial = make('i', 'avatar');
  const name = make('span', '');
  const badge = make('div', 'badge', initial, name);
  return { initial, name, badge, root: make('div', 'pin-body', badge, make('b', 'stem'), make('b', 'dot')) };
}
