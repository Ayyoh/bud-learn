import { cropSchema, pictureKindSchema, PICTURE_MAX_BYTES } from "@budlearn/contracts";
import type { Context } from "hono";
import { AppError, notFound } from "../../core/errors.ts";
import { orNotFound, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import { PICTURE_TYPE, type PictureService } from "./service.ts";

function parseKind(c: Context) {
  const kind = pictureKindSchema.safeParse(c.req.param("kind"));
  if (!kind.success) throw notFound();
  return kind.data;
}

function parseCrop(value: unknown) {
  try {
    return cropSchema.parse(JSON.parse(String(value)));
  } catch {
    throw new AppError("bad_request", "Choose which part of the picture to use.");
  }
}

export const createPictureRoutes = (pictures: PictureService) =>
  createRouter()
    .get("/pictures", async (c) => c.json(await pictures.list(c.get("user").id)))
    .put("/pictures/:kind", async (c) => {
      const kind = parseKind(c);
      const form = await c.req.formData().catch(() => {
        throw new AppError("bad_request", "The upload isn't valid.");
      });
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) throw new AppError("bad_request", "Choose a picture.");
      if (file.size > PICTURE_MAX_BYTES) throw new AppError("bad_request", "This picture is too large.");
      return c.json(await pictures.upload(c.get("user").id, kind, file, parseCrop(form.get("crop"))));
    })
    .delete("/pictures/:kind", async (c) => c.json(await pictures.remove(c.get("user").id, parseKind(c))))
    // For anyone signed in: a name and a look always show, so that people can be recognized.
    .get("/pictures/:id", async (c) =>
      c.body(orNotFound(await pictures.download(parseId(c))), 200, {
        "Content-Type": PICTURE_TYPE,
        // An id never gets another picture.
        "Cache-Control": "private, max-age=31536000, immutable",
      }),
    );
