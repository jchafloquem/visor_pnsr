import { Injectable } from '@angular/core';
import proj4 from 'proj4';
import type { PnsrPositionedProject, PnsrProject } from './pnsr.models';

export const PERU_UTM_SOUTH_ZONES = [17, 18, 19] as const;
export type PeruUtmSouthZone = typeof PERU_UTM_SOUTH_ZONES[number];

@Injectable({ providedIn: 'root' })
export class PnsrCoordinateService {
  constructor() {
    for (const zone of PERU_UTM_SOUTH_ZONES) this.ensureUtmProjection(zone, 'S');
  }

  convert(project: PnsrProject): PnsrPositionedProject | null {
    const raw1 = this.toNumber(project.dCoordenada1);
    const raw2 = this.toNumber(project.dCoordenada2);
    if (raw1 === null || raw2 === null || raw1 === 0 || raw2 === 0) return null;

    const locationType = String(project.vTipoUbicacion ?? '').trim().toLowerCase();
    let lon: number;
    let lat: number;
    let corrected = false;

    if (
      locationType.includes('geo')
      || locationType.includes('grado')
      || (Math.abs(raw1) <= 81.5 && Math.abs(raw2) <= 18.5)
    ) {
      lon = raw1;
      lat = raw2;
      if (!this.isInPeru(lon, lat)) {
        lon = raw2;
        lat = raw1;
        corrected = true;
      }
    } else {
      const zoneValue = Number(project.vCuadrante);
      if (zoneValue !== 17 && zoneValue !== 18 && zoneValue !== 19) return null;
      const zone: PeruUtmSouthZone = zoneValue;
      const candidates = [
        { east: raw1, north: raw2 },
        { east: raw2, north: raw1 },
      ];

      for (const candidate of candidates) {
        const geographic = this.convertUtmToGeographic(candidate.east, candidate.north, zone);
        if (geographic) {
          lon = geographic.lon;
          lat = geographic.lat;
          corrected = candidate !== candidates[0];
          return { project, lon, lat, corrected };
        }
      }
      return null;
    }

    return this.isInPeru(lon, lat) ? { project, lon, lat, corrected } : null;
  }

  hasCoordinatePair(project: PnsrProject): boolean {
    const raw1 = this.toNumber(project.dCoordenada1);
    const raw2 = this.toNumber(project.dCoordenada2);
    return raw1 !== null && raw2 !== null && raw1 !== 0 && raw2 !== 0;
  }

  centroidFromRings(rings: number[][][]): { lon: number; lat: number } | null {
    const points = rings.flat();
    if (!points.length || points.some(([lon, lat]) => !Number.isFinite(lon) || !Number.isFinite(lat))) {
      return null;
    }

    const meanLongitude = points.reduce((sum, [lon]) => sum + lon, 0) / points.length;
    const zone = Math.floor((meanLongitude + 180) / 6) + 1;
    if (!PERU_UTM_SOUTH_ZONES.includes(zone as PeruUtmSouthZone)) return null;
    const projection = this.ensureUtmProjection(zone, 'S');

    let crossSum = 0;
    let eastMoment = 0;
    let northMoment = 0;
    for (const ring of rings) {
      if (ring.length < 3) continue;
      const projected = ring.map(([lon, lat]) =>
        proj4('EPSG:4326', projection, [lon, lat])
      );
      for (let index = 0; index < projected.length; index++) {
        const [east, north] = projected[index];
        const [nextEast, nextNorth] = projected[(index + 1) % projected.length];
        const cross = east * nextNorth - nextEast * north;
        crossSum += cross;
        eastMoment += (east + nextEast) * cross;
        northMoment += (north + nextNorth) * cross;
      }
    }

    if (!Number.isFinite(crossSum) || Math.abs(crossSum) < Number.EPSILON) return null;
    const east = eastMoment / (3 * crossSum);
    const north = northMoment / (3 * crossSum);
    const [lon, lat] = proj4(projection, 'EPSG:4326', [east, north]);
    return this.isInPeru(lon, lat) ? { lon, lat } : null;
  }

  convertUtmToGeographic(
    east: number,
    north: number,
    zone: PeruUtmSouthZone
  ): { lon: number; lat: number } | null {
    if (!Number.isFinite(east) || !Number.isFinite(north)) return null;
    const [lon, lat] = proj4(this.ensureUtmProjection(zone, 'S'), 'EPSG:4326', [east, north]);
    return this.isInPeru(lon, lat) ? { lon, lat } : null;
  }

  convertGeographicToUtm(
    lon: number,
    lat: number,
    zone: number,
    hemisphere: 'N' | 'S'
  ): { east: number; north: number } | null {
    if (
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      lon < -180 ||
      lon > 180 ||
      lat < -80 ||
      lat > 84 ||
      !Number.isInteger(zone) ||
      zone < 1 ||
      zone > 60
    ) {
      return null;
    }

    const [east, north] = proj4(
      'EPSG:4326',
      this.ensureUtmProjection(zone, hemisphere),
      [lon, lat]
    );
    return Number.isFinite(east) && Number.isFinite(north) ? { east, north } : null;
  }

  private ensureUtmProjection(zone: number, hemisphere: 'N' | 'S'): string {
    const epsg = `EPSG:${(hemisphere === 'N' ? 32600 : 32700) + zone}`;
    if (!proj4.defs(epsg)) {
      const south = hemisphere === 'S' ? ' +south' : '';
      proj4.defs(
        epsg,
        `+proj=utm +zone=${zone}${south} +datum=WGS84 +units=m +no_defs +type=crs`
      );
    }
    return epsg;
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
