import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar.jsx';
import { bearing, metresBetween } from './geo.js';
import { initialOf } from './people.js';
import { STALE_AFTER, updatedText } from './time.js';

const GLIDE = 2_500; // a little under the time between updates, so movement looks continuous
const MOVING_FOR = 30_000; // hide the direction arrow this long after the last move

// `people` are those with a position: { user_id, display_name, lat, lng, accuracy, recorded_at }
export default function LiveMap({ people, myId }) {
  const box = useRef(null);
  const map = useRef(null);
  const markers = useRef(new Map());
  const [now, setNow] = useState(Date.now);
  const [following, setFollowing] = useState(null);

  useEffect(() => {
    map.current = L.map(box.current);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    map.current.on('zoomend', stackBadges);
    map.current.on('dragstart', () => setFollowing(null));
    showEveryone();
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => {
      clearInterval(timer);
      for (const marker of markers.current.values()) cancelAnimationFrame(marker.frame);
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
      cancelAnimationFrame(markers.current.get(id).frame);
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
      marker.circle.setRadius(p.accuracy ?? 0);
      if (marker.at?.lat !== p.lat || marker.at?.lng !== p.lng) moveTo(marker, p);
      marker.root.classList.toggle('moving', !!marker.movedAt && now - marker.movedAt < MOVING_FOR);
    }
    stackBadges();
  }, [people, now, myId]);

  useEffect(() => {
    const person = people.find((p) => p.user_id === following);
    if (person) map.current.panTo([person.lat, person.lng], { duration: 1 });
  }, [people, following]);

  // Glides a marker to its new place and turns its arrow the way the person is going.
  function moveTo(marker, { lat, lng, accuracy }) {
    const from = marker.pin.getLatLng();
    marker.at = { lat, lng };
    marker.turnedAt ??= marker.at;
    // Small hops are GPS wobble, not movement.
    if (metresBetween(marker.turnedAt, marker.at) > Math.max(6, Math.min(accuracy ?? 0, 50) / 2)) {
      marker.arrow.style.transform = `rotate(${bearing(marker.turnedAt, marker.at)}deg)`;
      marker.turnedAt = marker.at;
      marker.movedAt = Date.now();
    }
    const place = (point) => {
      marker.pin.setLatLng(point);
      marker.circle.setLatLng(point);
    };
    cancelAnimationFrame(marker.frame);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || document.hidden || metresBetween(from, marker.at) > 2_000) return place(marker.at);
    const began = performance.now();
    const step = (time) => {
      const part = Math.min(1, Math.max(0, (time - began) / GLIDE));
      place([from.lat + (lat - from.lat) * part, from.lng + (lng - from.lng) * part]);
      if (part < 1) marker.frame = requestAnimationFrame(step);
      else stackBadges();
    };
    marker.frame = requestAnimationFrame(step);
  }

  function showEveryone() {
    setFollowing(null);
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

  function follow(p) {
    if (following === p.user_id) return setFollowing(null);
    setFollowing(p.user_id);
    map.current.setView([p.lat, p.lng], Math.max(16, map.current.getZoom()));
    scrollToMap();
  }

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
            <button className="link" aria-pressed={following === p.user_id} onClick={() => follow(p)}>{following === p.user_id ? 'Stop following' : 'Follow'}</button>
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
  const arrow = make('b', 'arrow');
  return { initial, name, badge, arrow, root: make('div', 'pin-body', badge, make('b', 'stem'), arrow, make('b', 'dot')) };
}
