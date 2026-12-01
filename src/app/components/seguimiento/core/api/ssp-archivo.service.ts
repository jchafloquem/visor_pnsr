import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, Observable, of } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { StorageService } from '../storage/storage.service';
import { ArchivoMetadataDto } from './sscpi-api.models';

/**
 * Servicio de carga y descarga de evidencias hacia Drive vía backend (Decisión D7).
 * POST /api/v1/archivos -> retorna ArchivoMetadataDto con archivoId.
 */
@Injectable({ providedIn: 'root' })
export class SspArchivoService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly storage = inject(StorageService);
  private readonly apiBase = environment.sscpiApiUrl || '/api/v1';

  upload(
    file: File,
    entidadTipo: string,
    entidadId: number,
    tipoEvidencia: string
  ): Observable<ArchivoMetadataDto | null> {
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
