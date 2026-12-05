// Metro picks fileOps.native.ts (Android/iOS) or fileOps.web.ts (web) at bundle time.
// This file only gives TypeScript the shared shape; it is never loaded at runtime.
export * from './fileOps.native';
export type * from './fileOps.types';
