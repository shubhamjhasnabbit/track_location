const rad = (degrees) => (degrees * Math.PI) / 180;

// Metres between two { lat, lng } points. Accurate enough for the short hops between updates.
export function metresBetween(a, b) {
  const north = (b.lat - a.lat) * 111_320;
  const east = (b.lng - a.lng) * 111_320 * Math.cos(rad((a.lat + b.lat) / 2));
  return Math.hypot(north, east);
}

// Direction of travel in degrees: 0 is north, 90 is east.
export function bearing(a, b) {
  const north = b.lat - a.lat;
  const east = (b.lng - a.lng) * Math.cos(rad((a.lat + b.lat) / 2));
  return ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
}
