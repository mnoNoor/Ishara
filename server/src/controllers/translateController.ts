import { Request, Response } from "express";
import { clearDialectIndexCache } from "../services/signTrie.js";

export async function clearCache(req: Request, res: Response) {
  try {
    clearDialectIndexCache();
    return res.status(200).json({
      message: "Cache cleared successfully",
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to clear the cache",
    });
  }
}
