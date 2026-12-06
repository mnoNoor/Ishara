import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  login,
  register,
  logout,
  refreshToken,
  getCurrentUser,
} from "../controllers/authController.js";
import { authMiddleware } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { loginSchema, registerSchema } from "../validation/authSchema.js";

const router = Router();

const credentialsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "too many attempts, try again later" },
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "too many attempts, try again later" },
});

router.post(
  "/register",
  credentialsLimiter,
  validate(registerSchema),
  register,
);
router.post("/login", credentialsLimiter, validate(loginSchema), login);
router.post("/refresh-token", refreshLimiter, refreshToken);

router.post("/logout", logout);
router.get("/me", authMiddleware, getCurrentUser);

export default router;
