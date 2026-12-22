import { expect, test } from 'vitest';
import { bearing, metresBetween } from '../src/geo.js';

const here = { lat: 12.97, lng: 77.59 };
test('direction of travel', () => {
  for (const [lat, lng, degrees] of [[1, 0, 0], [0, 1, 90], [-1, 0, 180], [0, -1, 270]]) {
    expect(bearing(here, { lat: here.lat + lat / 1000, lng: here.lng + lng / 1000 })).toBeCloseTo(degrees, 0);
  }
});
test('distance', () => {
  expect(metresBetween(here, { ...here, lat: 12.971 })).toBeCloseTo(111.3, 0);
  expect(metresBetween(here, { ...here, lng: 77.591 })).toBeCloseTo(108.5, 0);
});
