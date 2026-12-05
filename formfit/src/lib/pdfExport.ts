// Metro picks pdfExport.native.ts (Android/iOS) or pdfExport.web.ts (web) at bundle time.
// This file only gives TypeScript the shared shape; it is never loaded at runtime.
export * from './pdfExport.native';
export type { PdfResult, PdfSourcePage } from './pdfExport.types';
