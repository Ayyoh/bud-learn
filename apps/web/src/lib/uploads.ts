import { DOCUMENT_MAX_BYTES, PICTURE_MAX_BYTES } from "@budlearn/contracts";

const MB = 1024 * 1024;
/** What the host lets through in one request, when that is less than the server accepts. Set in vite.config.ts. */
const hostMb = Number(import.meta.env.VITE_UPLOAD_MAX_MB) || Infinity;

export const documentMaxMb = Math.min(DOCUMENT_MAX_BYTES / MB, hostMb);
export const pictureMaxMb = Math.min(PICTURE_MAX_BYTES / MB, hostMb);
export const isLargerThan = (file: File, mb: number) => file.size > mb * MB;
