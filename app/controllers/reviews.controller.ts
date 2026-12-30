import { Request, Response } from "express";
import { selectTopReviews } from "../models/reviews.model";

const TOP_REVIEWS_LIMIT = 12;

/** GET /api/courses/reviews/top — the best course reviews for the home page. */
export const getTopReviews = async (_: Request, res: Response): Promise<void> => {
  try {
    res.status(200).send({ data: await selectTopReviews(TOP_REVIEWS_LIMIT) });
  } catch (e) {
    console.error(e);
    res.status(500).send({ message: "Ошибка сервера" });
  }
};
