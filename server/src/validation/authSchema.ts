import { z } from "zod";

const email = z.string().trim().toLowerCase().email();

const newPassword = z
  .string()
  .min(8)
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, {
    message: "password too long",
  });

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(200),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    email,
    password: newPassword,
    confirmPassword: z.string().min(1),
    dominantHand: z.enum(["right", "left", ""]).optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "passwords do not match",
    path: ["confirmPassword"],
  });
