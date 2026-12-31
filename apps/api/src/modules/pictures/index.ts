import { PICTURE_MAX_BYTES } from "@budlearn/contracts";
import type { Platform } from "../../core/feature.ts";
import type { ShopFeature } from "../shop/index.ts";
import { createPictureRepository } from "./repository.ts";
import { createPictureRoutes } from "./routes.ts";
import { createPictureService } from "./service.ts";

export { shrinkPicture } from "./prepare.ts";
export { PICTURE_TYPE, type PictureService } from "./service.ts";

/** Room for the form fields wrapped around the file. */
const MAX_UPLOAD_BYTES = PICTURE_MAX_BYTES + 64 * 1024;

/** The student's own profile picture and banner. */
export function createPicturesFeature({ db, storage }: Platform, { shop }: { shop: ShopFeature }) {
  const service = createPictureService({ pictures: createPictureRepository(db), storage, shop: shop.service });
  return {
    service,
    routes: createPictureRoutes(service),
    bodyLimit: { bytes: MAX_UPLOAD_BYTES, message: `Pictures can be up to ${PICTURE_MAX_BYTES / 1024 / 1024} MB.` },
  };
}

export type PicturesFeature = ReturnType<typeof createPicturesFeature>;
