import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, Observable, of } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { StorageService } from '../storage/storage.service';
import { ArchivoMetadataDto } from './sscpi-api.models';

export const ALLOWED_EVIDENCE_EXTENSIONS = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.csv',
  '.zip',
  '.txt',
] as const;

export const MAX_EVIDENCE_FILE_BYTES = 25 * 1024 * 1024;

/**
 * Servicio de carga y descarga de evidencias hacia Drive vía backend (Decisión D7).
 * POST /api/v1/archivos -> retorna ArchivoMetadataDto con archivoId.
 */
@Injectable({ providedIn: 'root' })
export class SspArchivoService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly storage = inject(StorageService);
  private readonly apiBase = environment.sscpiApiUrl || '/api/v1';

  validateFile(file: File): string | null {
    if (!file || file.size <= 0) {
      return 'El archivo está vacío o no es válido';
    }
    if (file.size > MAX_EVIDENCE_FILE_BYTES) {
      return 'El archivo supera el límite máximo permitido de 25 MB';
    }
    const lower = file.name.toLowerCase();
    const hasAllowedExt = ALLOWED_EVIDENCE_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!hasAllowedExt) {
      return `Tipo de archivo no permitido (${ALLOWED_EVIDENCE_EXTENSIONS.join(', ')})`;
    }
    return null;
  }

  upload(
    file: File,
    entidadTipo: string,
    entidadId: number,
    tipoEvidencia: string
  ): Observable<ArchivoMetadataDto | null> {
    if (this.validateFile(file)) {
      return of(null);
    }
    const hasToken = Boolean(this.storage.get<string | null>('access_token', null));
    if (!this.http || !hasToken) {
      return of(null);
    }

    const formData = new FormData();
    formData.append('file', file, file.name);
    formData.append('entidadTipo', entidadTipo);
    formData.append('entidadId', String(entidadId));
    formData.append('tipoEvidencia', tipoEvidencia);

    return this.http
      .post<ArchivoMetadataDto>(`${this.apiBase}/archivos`, formData)
      .pipe(catchError(() => of(null)));
  }

  getDownloadUrl(archivoId: number): string {
    return `${this.apiBase}/archivos/${archivoId}/descargar`;
  }
}
