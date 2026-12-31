import { type Crop, type PictureKind, picturesSchema } from "@budlearn/contracts";
import { type Http } from "../http.ts";

export const pictures = ({ baseUrl, request }: Http) => ({
  getPictures: (signal?: AbortSignal) => request("/api/pictures", picturesSchema, { signal }),
  /** Replaces the picture of this kind. A new banner is put on right away. */
  uploadPicture: (kind: PictureKind, file: File, crop: Crop) => {
    const body = new FormData();
    body.append("file", file);
    body.append("crop", JSON.stringify(crop));
    return request(`/api/pictures/${kind}`, picturesSchema, { method: "PUT", body });
  },
  removePicture: (kind: PictureKind) => request(`/api/pictures/${kind}`, picturesSchema, { method: "DELETE" }),
  /** Opening it needs someone to be signed in. */
  pictureUrl: (id: string) => `${baseUrl}/api/pictures/${id}`,
});
