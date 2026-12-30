import type { Crop, PictureKind, Pictures } from "@budlearn/contracts";
import type { FileStorage } from "../../infra/storage/storage.ts";
import type { ShopService } from "../shop/index.ts";
import { preparePicture } from "./prepare.ts";
import type { PictureRepository } from "./repository.ts";

export const PICTURE_TYPE = "image/webp";
const storageKey = (userId: string, id: string) => `pictures/${userId}/${id}`;

interface PictureDependencies {
  pictures: PictureRepository;
  storage: FileStorage;
  shop: ShopService;
}

export function createPictureService({ pictures, storage, shop }: PictureDependencies) {
  /** Nothing refers to these any more, so failing to delete one only wastes a little space. */
  async function discard(userId: string, ids: string[]): Promise<void> {
    const results = await Promise.allSettled(ids.map((id) => storage.delete(storageKey(userId, id))));
    for (const result of results) if (result.status === "rejected") console.error("Couldn't delete a picture", result.reason);
  }

  return {
    list: (userId: string): Promise<Pictures> => pictures.list(userId),

    async upload(userId: string, kind: PictureKind, file: File, crop: Crop): Promise<Pictures> {
      const content = await preparePicture(new Uint8Array(await file.arrayBuffer()), kind, crop);
      const id = crypto.randomUUID();
      await storage.put(storageKey(userId, id), content, PICTURE_TYPE);
      let replaced: string[];
      try {
        replaced = await pictures.replace(userId, kind, id);
      } catch (error) {
        await discard(userId, [id]);
        throw error;
      }
      if (kind === "banner") await shop.wearOwnBanner(userId, true);
      await discard(userId, replaced);
      return pictures.list(userId);
    },

    async remove(userId: string, kind: PictureKind): Promise<Pictures> {
      if (kind === "banner") await shop.wearOwnBanner(userId, false);
      await discard(userId, await pictures.remove(userId, kind));
      return pictures.list(userId);
    },

    /** Null when it doesn't exist. */
    async download(id: string): Promise<Uint8Array<ArrayBuffer> | null> {
      const owner = await pictures.ownerOf(id);
      return owner === null ? null : storage.get(storageKey(owner, id));
    },
  };
}

export type PictureService = ReturnType<typeof createPictureService>;
