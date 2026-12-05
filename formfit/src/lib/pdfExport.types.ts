export interface PdfSourcePage {
  uri: string;
  mimeType?: string;
}

export interface PdfPageLayout {
  size: 'a4' | 'letter';
  orientation: 'portrait' | 'landscape';
}

export interface PdfResult {
  uri: string;
  bytes: number;
}
