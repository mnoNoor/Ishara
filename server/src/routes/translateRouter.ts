import { Router } from "express";
import { clearCache } from "../controllers/translateController.js";
import { authMiddleware, roleMiddleware } from "../middleware/auth.js";

const router = Router();

router.post(
  "/clear-cache",
  authMiddleware,
  roleMiddleware(["admin"]),
  clearCache,
);

export default router;
