import express from "express";
import {
  getQuizById,
  getQuizes,
  createQuiz,
  updateQuiz,
  deleteQuiz,
  checkQuizAnswers,
  createQuizAttempt,
  getQuizAttempts,
} from "../controllers/quizes.controller";
import { requireAdmin } from "../middlewares/requireAdmin.middleware";
import authMiddleware from "../middlewares/auth.middleware";

const router = express.Router();

router.get("/", getQuizes);
router.get("/:id", getQuizById);
router.post("/:id/check", checkQuizAnswers);
router.get("/:id/attempts", authMiddleware, getQuizAttempts);
router.post("/:id/attempts", authMiddleware, createQuizAttempt);
router.post("/", requireAdmin, createQuiz);
router.patch("/:id", requireAdmin, updateQuiz);
router.delete("/:id", requireAdmin, deleteQuiz);

export default router;
