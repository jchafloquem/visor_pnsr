import { Injectable } from '@angular/core';
import proj4 from 'proj4';
import type { PnsrPositionedProject, PnsrProject } from './pnsr.models';

@Injectable({ providedIn: 'root' })
export class PnsrCoordinateService {
  constructor() {
    proj4.defs([
      ['EPSG:32717', '+proj=utm +zone=17 +south +datum=WGS84 +units=m +no_defs +type=crs'],
      ['EPSG:32718', '+proj=utm +zone=18 +south +datum=WGS84 +units=m +no_defs +type=crs'],
      ['EPSG:32719', '+proj=utm +zone=19 +south +datum=WGS84 +units=m +no_defs +type=crs'],
    ]);
  }

  convert(project: PnsrProject): PnsrPositionedProject | null {
    const raw1 = this.toNumber(project.dCoordenada1);
    const raw2 = this.toNumber(project.dCoordenada2);
    if (raw1 === null || raw2 === null || raw1 === 0 || raw2 === 0) return null;

    const locationType = String(project.vTipoUbicacion ?? '').trim().toLowerCase();
    let lon: number;
    let lat: number;
    let corrected = false;

    if (locationType.includes('geo') || (Math.abs(raw1) <= 81.5 && Math.abs(raw2) <= 18.5)) {
      lon = raw1;
      lat = raw2;
      if (!this.isInPeru(lon, lat)) {
        lon = raw2;
        lat = raw1;
        corrected = true;
      }
    } else {
      const zone = Number(project.vCuadrante);
      if (![17, 18, 19].includes(zone)) return null;
      const candidates = [
        { east: raw1, north: raw2 },
        { east: raw2, north: raw1 },
      ];

      for (const candidate of candidates) {
        const result = proj4(`EPSG:${32700 + zone}`, 'EPSG:4326', [candidate.east, candidate.north]);
        const candidateLon = result[0];
        const candidateLat = result[1];
        if (this.isInPeru(candidateLon, candidateLat)) {
          lon = candidateLon;
          lat = candidateLat;
          corrected = candidate !== candidates[0];
          return { project, lon, lat, corrected };
        }
      }
      return null;
    }

    return this.isInPeru(lon, lat) ? { project, lon, lat, corrected } : null;
  }

  private toNumber(value: unknown): number | null {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'string' || value.trim() === '') return null;
    const parsed = Number(value.replace(',', '.').trim());
    return Number.isFinite(parsed) ? parsed : null;
  }

  private isInPeru(lon: number, lat: number): boolean {
    return Number.isFinite(lon)
      && Number.isFinite(lat)
      && lon >= -81.5
      && lon <= -68.5
      && lat >= -18.5
      && lat <= 0;
  }
}
