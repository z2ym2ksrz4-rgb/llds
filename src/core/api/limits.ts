/** Largest file a member can upload (folders and choreography videos). The storage bucket enforces the same limit. */
export const MAX_UPLOAD_GB = 2;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_GB * 1024 * 1024 * 1024;
/** Files above this go up in resumable 6 MB pieces, so a long phone video survives a shaky connection. */
export const RESUMABLE_FROM_BYTES = 6 * 1024 * 1024;
export type UploadProgress = (sentBytes: number, totalBytes: number) => void;
