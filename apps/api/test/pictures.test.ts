import { NO_PICTURES, PICTURE_SIZES, picturesSchema, PLAIN_LOOK, profileCardSchema, wardrobeSchema } from "@budlearn/contracts";
import sharp from "sharp";
import { afterAll, beforeEach, expect, it } from "vitest";
import { createTestApp, origin } from "./harness.ts";

const { app, close, files, send, signUp, signUpWithCookie, removeUsers } = createTestApp();
const [ana, ben] = ["picture-ana@example.com", "picture-ben@example.com"] as const;
beforeEach(() => removeUsers(ana, ben));
afterAll(close);

const whole = { left: 0, top: 0, width: 1, height: 1 };
/** Left half red, right half blue. */
const twoColors = () =>
  sharp({ create: { width: 200, height: 100, channels: 3, background: "#ff0000" } }).composite([
    { input: { create: { width: 100, height: 100, channels: 3, background: "#0000ff" } }, left: 100, top: 0 },
  ]);
const colorOf = async (content: Uint8Array) => {
  const { dominant } = await sharp(content).stats();
  return dominant.r > dominant.b ? "red" : "blue";
};

it("keeps the chosen part of a picture, replaces it, and shows it to others", async () => {
  const { as, cookie } = await signUpWithCookie(ana);
  const upload = (kind: string, content: Buffer<ArrayBuffer> | string, crop: unknown = whole) => {
    const body = new FormData();
    body.append("file", new File([content], "me.png"));
    body.append("crop", JSON.stringify(crop));
    return app.request(`${origin}/api/pictures/${kind}`, { method: "PUT", body, headers: { Cookie: cookie, Origin: origin } });
  };
  const stored = () => [...files.keys()].filter((key) => key.startsWith("pictures/"));
  expect(await (await as("GET", "/api/pictures")).json()).toEqual(NO_PICTURES);

  // Stored sideways with a note to turn it a quarter, so red is on top.
  const photo = await twoColors().jpeg().withExif({ IFD3: { GPSLatitudeRef: "N" } }).withMetadata({ orientation: 6 }).toBuffer();
  const response = await upload("avatar", photo, { ...whole, top: 0.5, height: 0.5 });
  expect(response.status).toBe(200);
  const first = picturesSchema.parse(await response.json());
  expect(first.banner).toBeNull();
  const seen = await as("GET", `/api/pictures/${first.avatar}`);
  expect(seen.headers.get("Content-Type")).toBe("image/webp");
  const picture = new Uint8Array(await seen.arrayBuffer());
  expect(await sharp(picture).metadata()).toMatchObject({ format: "webp", ...PICTURE_SIZES.avatar });
  expect((await sharp(picture).metadata()).exif).toBeUndefined();
  expect(await colorOf(picture)).toBe("blue");

  for (const format of ["png", "webp", "gif", "avif"] as const) {
    expect((await upload("avatar", await twoColors().toFormat(format).toBuffer())).status, format).toBe(200);
  }
  expect(stored()).toHaveLength(1);
  expect((await as("GET", `/api/pictures/${first.avatar}`)).status).toBe(404);

  const banner = picturesSchema.parse(await (await upload("banner", await twoColors().png().toBuffer())).json());
  const look = async () => wardrobeSchema.parse(await (await as("GET", "/api/wardrobe")).json()).look;
  expect(await look()).toEqual({ ...PLAIN_LOOK, banner: "own" });
  const card = async () => profileCardSchema.parse(await (await as("GET", "/api/profile-card?as=everyone&timeZone=UTC")).json());
  expect((await card()).pictures).toEqual(banner);
  const asBen = await signUp(ben);
  expect((await asBen("GET", `/api/pictures/${banner.banner}`)).status).toBe(200);
  expect((await send("GET", `/api/pictures/${banner.banner}`)).status).toBe(401);
  await asBen("DELETE", "/api/pictures/banner");
  expect((await card()).pictures).toEqual(banner);

  expect(await (await as("DELETE", "/api/pictures/banner")).json()).toEqual({ ...banner, banner: null });
  expect(await look()).toEqual(PLAIN_LOOK);
  expect((await as("DELETE", "/api/pictures/avatar")).status).toBe(200);
  expect(stored()).toEqual([]);

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect width="9" height="9"/></svg>';
  for (const bad of ["not a picture", svg]) expect((await upload("avatar", bad)).status).toBe(400);
  const good = await twoColors().png().toBuffer();
  expect((await upload("avatar", good, { ...whole, width: 0 })).status).toBe(400);
  expect((await upload("cover", good)).status).toBe(404);
  expect(stored()).toEqual([]);
});
