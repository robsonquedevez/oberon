import { describe, expect, it } from 'vitest';
import { confirmsPresence, distanceInMeters } from './index.js';

describe('distanceInMeters', () => {
  const gate = { latitude: -22.76, longitude: -47.7 };

  it('mede deslocamentos curtos em qualquer direção', () => {
    // Um milésimo de grau de latitude tem cerca de 111,2 m; o de longitude encolhe com o cosseno.
    expect(distanceInMeters(gate, { ...gate, latitude: -22.761 })).toBeCloseTo(111.2, 0);
    expect(distanceInMeters(gate, { ...gate, longitude: -47.701 })).toBeCloseTo(102.5, 0);
    expect(distanceInMeters(gate, gate)).toBe(0);
  });

  it('confere com uma distância conhecida (São Paulo ao Rio, cerca de 361 km)', () => {
    const km =
      distanceInMeters(
        { latitude: -23.5505, longitude: -46.6333 },
        { latitude: -22.9068, longitude: -43.1729 },
      ) / 1000;
    expect(km).toBeGreaterThan(355);
    expect(km).toBeLessThan(365);
  });

  it('funciona perto da linha de data', () => {
    const d = distanceInMeters(
      { latitude: 0, longitude: 179.9999 },
      { latitude: 0, longitude: -179.9999 },
    );
    expect(d).toBeLessThan(25);
  });
});

describe('confirmsPresence', () => {
  const checkpoint = { latitude: -22.76, longitude: -47.7, radiusMeters: 30 };
  const reading = { latitude: -22.76, longitude: -47.7, accuracyMeters: 8, mocked: false };

  it('exige estar no raio, com uma leitura precisa e verdadeira', () => {
    expect(confirmsPresence(reading, checkpoint)).toBe(true);
    expect(confirmsPresence({ ...reading, latitude: -22.7603 }, checkpoint)).toBe(false);
    expect(confirmsPresence({ ...reading, accuracyMeters: 50 }, checkpoint)).toBe(true);
    expect(confirmsPresence({ ...reading, accuracyMeters: 51 }, checkpoint)).toBe(false);
    expect(confirmsPresence({ ...reading, mocked: true }, checkpoint)).toBe(false);
  });
});
