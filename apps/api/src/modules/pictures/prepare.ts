import { type Crop, PICTURE_SIZES, type PictureKind } from "@budlearn/contracts";
import sharp from "sharp";
import { AppError } from "../../core/errors.ts";

/** A small file can unpack into an enormous picture, so this is checked before unpacking. */
const MAX_PIXELS = 100_000_000;
/** What sharp calls the formats students may use. It opens others too, such as SVG, which can refer to other files. */
const formats = new Set(["png", "jpeg", "webp", "gif", "heif"]);

/**
 * Makes a small WebP of the chosen part. Writing the picture anew also leaves out everything else in the file, such as
 * where a photo was taken.
 */
export async function preparePicture(content: Uint8Array, kind: PictureKind, crop: Crop): Promise<Uint8Array<ArrayBuffer>> {
  try {
    const image = sharp(content, { limitInputPixels: MAX_PIXELS });
    const { format, autoOrient } = await image.metadata();
    if (!formats.has(format)) throw new Error(`Unsupported format: ${format}`);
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
  } catch {
    throw new AppError("bad_request", "This picture can't be opened. Try another PNG, JPG, WebP, GIF or AVIF.");
  }
}
