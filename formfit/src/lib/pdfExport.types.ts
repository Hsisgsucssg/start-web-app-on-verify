export interface PdfSourcePage {
  uri: string;
  mimeType?: string;
}

export interface PdfResult {
  uri: string;
  bytes: number;
}
