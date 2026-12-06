import { z } from "zod";
import { DIALECTS } from "../constants/dialects.js";

const MAX_FRAMES = 600;
const MIN_FRAMES_WITH_HAND = 8;

const CATEGORIES = [
  "general",
  "greetings",
  "numbers",
  "family",
  "colors",
  "animals",
  "food",
  "emotions",
  "body_parts",
  "clothing",
  "weather",
] as const;

const landmarkSchema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number(),
  visibility: z.number().optional(),
  presence: z.number().optional(),
});

const handDataSchema = z.object({
  landmarks: z.array(landmarkSchema).length(21),
});

const poseDataSchema = z.object({
  landmarks: z.array(landmarkSchema).max(10),
});

const faceDataSchema = z.object({
  landmarks: z.array(landmarkSchema).max(500),
});

const frameSchema = z.object({
  timestamp: z.number(),
  hands: z.object({
    left: handDataSchema.nullable(),
    right: handDataSchema.nullable(),
  }),
  pose: poseDataSchema.nullable(),
  face: faceDataSchema.nullable(),
});

type ParsedFrame = z.infer<typeof frameSchema>;

const hasHand = (frame: ParsedFrame) =>
  frame.hands.left !== null || frame.hands.right !== null;

const hasAnyModality = (frame: ParsedFrame) =>
  hasHand(frame) || frame.pose !== null || frame.face !== null;

export const recordSignSchema = z.object({
  word: z.string().min(1).max(255),
  arabicText: z.string().trim().min(1).max(255),
  category: z.enum(CATEGORIES).optional().default("general"),
  difficulty: z
    .enum(["beginner", "intermediate", "advanced"])
    .optional()
    .default("beginner"),
  dialect: z.enum(DIALECTS),
  videoUrl: z.string().optional().default(""),
  imageUrls: z.array(z.string()).optional().default([]),
  landmarksJson: z
    .array(frameSchema)
    .min(1)
    .max(MAX_FRAMES)
    .transform((frames) => frames.filter(hasAnyModality))
    .refine((frames) => frames.filter(hasHand).length >= MIN_FRAMES_WITH_HAND, {
      message: `التسجيل يحتاج ${MIN_FRAMES_WITH_HAND} إطارات على الأقل فيها يد واضحة`,
    }),
});
