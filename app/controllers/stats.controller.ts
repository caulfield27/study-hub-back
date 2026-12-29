import { Request, Response } from "express";
import { selectStats } from "../models/stats.model";

/** GET /api/stats */
export const getStats = async (_req: Request, res: Response): Promise<void> => {
  try {
    const data = await selectStats();
    res.status(200).send({ data });
  } catch (e) {
    console.error(e);
    res.status(500).send({ message: "Ошибка сервера" });
  }
};
