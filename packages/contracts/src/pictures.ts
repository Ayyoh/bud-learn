import { z } from "zod";
import { idSchema } from "./ids.ts";

// Pictures a student puts on their profile. Everyone who can see the profile sees them.

export const pictureKinds = ["avatar", "banner"] as const;
export type PictureKind = (typeof pictureKinds)[number];
export const pictureKindSchema = z.enum(pictureKinds);

export const PICTURE_MAX_BYTES = 15 * 1024 * 1024;
/** Of an animated picture, the first image is used. */
export const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"] as const;
/** The size each kind is kept at. */
export const PICTURE_SIZES: Record<PictureKind, { width: number; height: number }> = {
  avatar: { width: 512, height: 512 },
  banner: { width: 1500, height: 400 },
};

const fraction = z.number().min(0).max(1);
/** The part of a picture to keep, in fractions of its width and height. */
export const cropSchema = z.object({ left: fraction, top: fraction, width: fraction.gt(0), height: fraction.gt(0) });
export type Crop = z.infer<typeof cropSchema>;

/** The id of each picture, or null where there is none. A new picture gets a new id. */
export const picturesSchema = z.object({ avatar: idSchema.nullable(), banner: idSchema.nullable() });
export type Pictures = z.infer<typeof picturesSchema>;
export const NO_PICTURES: Pictures = { avatar: null, banner: null };
