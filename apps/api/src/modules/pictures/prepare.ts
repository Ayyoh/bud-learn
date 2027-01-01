import { type Crop, PICTURE_SIZES, type PictureKind } from "@budlearn/contracts";
import sharp, { type Sharp } from "sharp";
import { AppError } from "../../core/errors.ts";

/** A small file can unpack into an enormous picture, so this is checked before unpacking. */
const MAX_PIXELS = 100_000_000;
/** What sharp calls the formats students may use. It opens others too, such as SVG, which can refer to other files. */
const formats = new Set(["png", "jpeg", "webp", "gif", "heif"]);

async function checked(image: Sharp) {
  const metadata = await image.metadata();
  if (!formats.has(metadata.format)) throw new Error(`Unsupported format: ${metadata.format}`);
  return metadata;
}

async function opened<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch {
    throw new AppError("bad_request", "This picture can't be opened. Try another PNG, JPG, WebP, GIF or AVIF.");
  }
}

/**
 * Makes a small WebP of the chosen part. Writing the picture anew also leaves out everything else in the file, such as
 * where a photo was taken.
 */
export async function preparePicture(content: Uint8Array, kind: PictureKind, crop: Crop): Promise<Uint8Array<ArrayBuffer>> {
  return opened(async () => {
    const image = sharp(content, { limitInputPixels: MAX_PIXELS });
    const { autoOrient } = await checked(image);
    const left = Math.min(autoOrient.width - 1, Math.round(crop.left * autoOrient.width));
    const top = Math.min(autoOrient.height - 1, Math.round(crop.top * autoOrient.height));
    const result = await image
      // Phone photos are often stored sideways with a note to turn them.
      .rotate()
      .extract({
        left,
        top,
        width: Math.max(1, Math.min(autoOrient.width - left, Math.round(crop.width * autoOrient.width))),
        height: Math.max(1, Math.min(autoOrient.height - top, Math.round(crop.height * autoOrient.height))),
      })
      .resize({ ...PICTURE_SIZES[kind], fit: "cover" })
      .webp({ quality: 85 })
      .toBuffer();
    return new Uint8Array(result);
  });
}

/** Makes a WebP of the whole picture that fits in a square, in the same careful way. */
export async function shrinkPicture(content: Uint8Array, maxSide: number): Promise<{ content: Uint8Array<ArrayBuffer>; width: number; height: number }> {
  return opened(async () => {
    const image = sharp(content, { limitInputPixels: MAX_PIXELS });
    await checked(image);
    const { data, info } = await image
      .rotate()
      .resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return { content: new Uint8Array(data), width: info.width, height: info.height };
  });
}
