import { Injectable } from '@angular/core';

export interface ParsedWorkbookSheet {
  name: string;
  rows: string[][];
}

export interface ParsedWorkbook {
  fileName: string;
  sheets: ParsedWorkbookSheet[];
}

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  data: Uint8Array;
}

/**
 * Lector nativo en navegador para archivos .csv, .tsv y .xlsx sin dependencias externas.
 * Usa Web Streams (`DecompressionStream('deflate-raw')`) y `DOMParser` para extraer hojas de cálculo.
 */
@Injectable({ providedIn: 'root' })
export class XlsxImportService {
  async parseFile(file: File): Promise<ParsedWorkbook> {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
      const text = await file.text();
      return {
        fileName: file.name,
        sheets: [{ name: 'Hoja1', rows: this.parseDelimitedText(text, ext === 'tsv' ? '\t' : undefined) }],
      };
    }

    const buffer = await file.arrayBuffer();
    const entries = await this.unzip(new Uint8Array(buffer));
    return this.parseXlsxEntries(file.name, entries);
  }

  private parseDelimitedText(text: string, forcedSep?: string): string[][] {
    const clean = text.replace(/^\uFEFF/, '');
    const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (!lines.length) return [];

    const first = lines[0];
    const sep =
      forcedSep ??
      ((first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0)
        ? ';'
        : first.includes('\t')
          ? '\t'
          : ',');

    return lines.map((line) => this.splitDelimitedLine(line, sep));
  }

  private splitDelimitedLine(line: string, sep: string): string[] {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === sep && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  }

  private async unzip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const eocdOffset = this.findEocdOffset(bytes, view);
    const entries = new Map<string, Uint8Array>();
    const rawEntries: ZipEntry[] = [];

    if (eocdOffset >= 0) {
      const total = view.getUint16(eocdOffset + 10, true);
      let cdOffset = view.getUint32(eocdOffset + 16, true);
      for (let i = 0; i < total && cdOffset + 46 <= bytes.length; i++) {
        if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
        const method = view.getUint16(cdOffset + 10, true);
        const compressedSize = view.getUint32(cdOffset + 20, true);
        const nameLen = view.getUint16(cdOffset + 28, true);
        const extraLen = view.getUint16(cdOffset + 30, true);
        const commentLen = view.getUint16(cdOffset + 32, true);
        const localHeaderOffset = view.getUint32(cdOffset + 42, true);
        const name = new TextDecoder().decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));

        if (localHeaderOffset + 30 <= bytes.length && view.getUint32(localHeaderOffset, true) === 0x04034b50) {
          const lNameLen = view.getUint16(localHeaderOffset + 26, true);
          const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
          const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
          rawEntries.push({
            name,
            method,
            compressedSize,
            data: bytes.subarray(dataStart, dataStart + compressedSize),
          });
        }
        cdOffset += 46 + nameLen + extraLen + commentLen;
      }
    }

    for (const entry of rawEntries) {
      if (entry.name.endsWith('/')) continue;
      if (entry.method === 0) {
        entries.set(entry.name, entry.data);
      } else if (entry.method === 8) {
        const inflated = await this.inflateRaw(entry.data);
        entries.set(entry.name, inflated);
      }
    }
    return entries;
  }

  private findEocdOffset(bytes: Uint8Array, view: DataView): number {
    const min = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= min; i--) {
      if (view.getUint32(i, true) === 0x06054b50) return i;
    }
    return -1;
  }

  private async inflateRaw(data: Uint8Array): Promise<Uint8Array> {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Tu navegador no soporta descompresión nativa de archivos .xlsx. Exporta la hoja como CSV.');
    }
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([copy]).stream().pipeThrough(ds);
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  }

  private parseXlsxEntries(fileName: string, entries: Map<string, Uint8Array>): ParsedWorkbook {
    const decoder = new TextDecoder('utf-8');
    const parser = new DOMParser();

    const sharedStrings: string[] = [];
    const ssBytes = entries.get('xl/sharedStrings.xml');
    if (ssBytes) {
      const ssDoc = parser.parseFromString(decoder.decode(ssBytes), 'application/xml');
      const siNodes = Array.from(ssDoc.getElementsByTagName('si'));
      for (const si of siNodes) {
        const tNodes = Array.from(si.getElementsByTagName('t'));
        sharedStrings.push(tNodes.map((n) => n.textContent ?? '').join(''));
      }
    }

    const relMap = new Map<string, string>();
    const relBytes = entries.get('xl/_rels/workbook.xml.rels');
    if (relBytes) {
      const relDoc = parser.parseFromString(decoder.decode(relBytes), 'application/xml');
      for (const rel of Array.from(relDoc.getElementsByTagName('Relationship'))) {
        const id = rel.getAttribute('Id');
        const target = rel.getAttribute('Target');
        if (id && target) {
          relMap.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`);
        }
      }
    }

    const sheetSpecs: Array<{ name: string; path: string }> = [];
    const wbBytes = entries.get('xl/workbook.xml');
    if (wbBytes) {
      const wbDoc = parser.parseFromString(decoder.decode(wbBytes), 'application/xml');
      for (const s of Array.from(wbDoc.getElementsByTagName('sheet'))) {
        const name = s.getAttribute('name') || 'Hoja';
        const rId = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || '';
        const target = relMap.get(rId);
        if (target && entries.has(target)) {
          sheetSpecs.push({ name, path: target });
        }
      }
    }

    if (!sheetSpecs.length) {
      for (const key of entries.keys()) {
        if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(key)) {
          sheetSpecs.push({ name: key.split('/').pop()?.replace('.xml', '') ?? 'Hoja', path: key });
        }
      }
    }

    const sheets: ParsedWorkbookSheet[] = sheetSpecs.map((spec) => {
      const xml = decoder.decode(entries.get(spec.path)!);
      const doc = parser.parseFromString(xml, 'application/xml');
      return {
        name: spec.name,
        rows: this.extractSheetRows(doc, sharedStrings),
      };
    });

    if (!sheets.length) {
      throw new Error('No se encontraron hojas legibles en el archivo.');
    }

    return { fileName, sheets };
  }

  private extractSheetRows(doc: Document, sharedStrings: string[]): string[][] {
    const rows: string[][] = [];
    const rowNodes = Array.from(doc.getElementsByTagName('row'));
    for (const rowNode of rowNodes) {
      const rowCells: string[] = [];
      const cNodes = Array.from(rowNode.getElementsByTagName('c'));
      for (const cNode of cNodes) {
        const ref = cNode.getAttribute('r') || '';
        const colIdx = ref ? this.colRefToIndex(ref) : rowCells.length;
        const type = cNode.getAttribute('t') || '';
        let val = '';

        if (type === 's') {
          const v = cNode.getElementsByTagName('v')[0]?.textContent;
          const idx = Number(v);
          val = Number.isFinite(idx) ? (sharedStrings[idx] ?? '') : '';
        } else if (type === 'inlineStr') {
          val = Array.from(cNode.getElementsByTagName('t'))
            .map((t) => t.textContent ?? '')
            .join('');
        } else {
          val = cNode.getElementsByTagName('v')[0]?.textContent ?? '';
        }

        while (rowCells.length <= colIdx) rowCells.push('');
        rowCells[colIdx] = val.trim();
      }
      if (rowCells.some((c) => c.length > 0)) {
        rows.push(rowCells);
      }
    }
    return rows;
  }

  private colRefToIndex(ref: string): number {
    const match = /^([A-Z]+)/i.exec(ref);
    if (!match) return 0;
    const letters = match[1].toUpperCase();
    let idx = 0;
    for (let i = 0; i < letters.length; i++) {
      idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return idx - 1;
  }
}
