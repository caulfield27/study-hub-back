import { Router } from "express";
import {
  registrUser,
  login,
  getMe,
  updateMe,
  handleChangePassport,
} from "../controllers/auth.controller";
import multer from "multer";
import authMiddleware from "../middlewares/auth.middleware";
import { oauthCallback, startOAuth } from "../controllers/oauth.controller";
import { getContinueCourses } from "../controllers/progress.controller";
import { getMyQuizResults } from "../controllers/quizes.controller";

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

router.post("/register", registrUser);
router.post("/login", login);

// OAuth: Google / GitHub
router.get("/auth/:provider", startOAuth);
router.get("/auth/:provider/callback", oauthCallback);

router.put("/me/password", authMiddleware, handleChangePassport);
router.put("/me", authMiddleware, upload.array("avatar"), updateMe);
router.get("/me", authMiddleware, getMe);
router.get("/me/courses", authMiddleware, getContinueCourses);
router.get("/me/quiz-results", authMiddleware, getMyQuizResults);

export default router;
