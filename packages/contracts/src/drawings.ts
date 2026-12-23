import { z } from "zod";
import { idSchema } from "./ids.ts";

const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const coordinate = z.number().min(-100_000).max(100_000);

export const strokeSchema = z.object({
  id: idSchema,
  type: z.literal("stroke"),
  points: z.array(z.tuple([coordinate, coordinate])).min(1).max(50_000),
  color,
  width: z.number().positive().max(200),
});
export const boardTextSchema = z.object({
  id: idSchema,
  type: z.literal("text"),
  x: coordinate,
  y: coordinate,
  text: z.string().min(1).max(10_000),
  color,
  size: z.number().positive().max(200),
});
export const boardItemsSchema = z.array(z.discriminatedUnion("type", [strokeSchema, boardTextSchema])).max(10_000);

export const drawingNameSchema = z.string().trim().min(1, "Enter a name.").max(80, "Use 80 characters or fewer.");

export const drawingSchema = z.object({ id: idSchema, name: z.string(), updatedAt: z.iso.datetime() });
export const drawingListSchema = z.array(drawingSchema);
export const drawingDetailSchema = drawingSchema.extend({ items: boardItemsSchema });

/** The name is used only when this creates the drawing, so saving can't undo a rename. */
export const saveDrawingSchema = z.object({ name: drawingNameSchema, items: boardItemsSchema });
export const renameDrawingSchema = z.object({ name: drawingNameSchema });

export type Stroke = z.infer<typeof strokeSchema>;
export type BoardText = z.infer<typeof boardTextSchema>;
export type BoardItem = Stroke | BoardText;
export type Drawing = z.infer<typeof drawingSchema>;
export type DrawingDetail = z.infer<typeof drawingDetailSchema>;
export type SaveDrawing = z.infer<typeof saveDrawingSchema>;
