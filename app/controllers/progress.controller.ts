import { Request, Response } from "express";
import {
  selectContinueCourses,
  selectCourseProgress,
  upsertLessonProgress,
} from "../models/progress.model";
import { AppError } from "../types/common";
import { LessonProgressBody } from "../types/courses";

const MAX_DURATION_SECONDS = 24 * 60 * 60;

function parseCourseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function sendError(res: Response, e: unknown) {
  const err = e as AppError;
  res.status(err?.status ?? 500).send({ message: err?.status ? err.message : "Ошибка сервера" });
  if (!err?.status) console.error(e);
}

/** GET /api/courses/:id/progress — the signed-in user's progress for every lesson. */
export const getCourseProgress = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const courseId = parseCourseId(req.params.id);
    if (!courseId || !req.user?.id) {
      res.status(400).send({ message: "Неверный id курса" });
      return;
    }
    const data = await selectCourseProgress(req.user.id, courseId);
    res.status(200).send({ data });
  } catch (e) {
    sendError(res, e);
  }
};

/** PUT /api/courses/:id/progress — { lesson_path, position, duration } in seconds. */
export const saveLessonProgress = async (
  req: Request<{ id: string }, {}, LessonProgressBody>,
  res: Response,
): Promise<void> => {
  try {
    const courseId = parseCourseId(req.params.id);
    const { lesson_path, position, duration } = req.body ?? {};

    if (!courseId || !req.user?.id) {
      res.status(400).send({ message: "Неверный id курса" });
      return;
    }
    if (
      typeof lesson_path !== "string" ||
      !lesson_path ||
      lesson_path.length > 1000 ||
      typeof position !== "number" ||
      typeof duration !== "number" ||
      !Number.isFinite(position) ||
      !Number.isFinite(duration) ||
      position < 0 ||
      duration <= 0 ||
      duration > MAX_DURATION_SECONDS
    ) {
      res.status(400).send({ message: "Неверные данные прогресса" });
      return;
    }

    const data = await upsertLessonProgress(
      req.user.id,
      courseId,
      lesson_path,
      Math.min(position, duration),
      duration,
    );
    res.status(200).send({ data, message: "Прогресс сохранён" });
  } catch (e) {
    sendError(res, e);
  }
};

const CONTINUE_LIMIT = 4;

/** GET /api/me/courses — started, unfinished courses with the lesson to continue. */
export const getContinueCourses = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user?.id) {
      res.status(401).send({ message: "Пользователь не авторизован" });
      return;
    }
    const data = await selectContinueCourses(req.user.id, CONTINUE_LIMIT);
    res.status(200).send({ data });
  } catch (e) {
    sendError(res, e);
  }
};
