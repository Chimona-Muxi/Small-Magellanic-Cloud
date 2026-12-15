// A single, bounded, in-memory attachment per direction for an approved
// shared window. The relay only receives encrypted metadata and chunks.
export const maxFileSize = 10 * 1024 * 1024;
export const chunkSize = 240 * 1024;
export const maxChunks = Math.ceil(maxFileSize / chunkSize);
export const chunkEnvelope = 450000;
