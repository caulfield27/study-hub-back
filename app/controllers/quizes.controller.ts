import { Request, Response } from "express";
import {
  selectQuizes,
  selectQuizById,
  insertQuizModal,
  updateQuizModel,
  deleteQuizModal,
} from "../models/quizes.model";
import {
  insertQuizAttempt,
  selectBestResults,
  selectQuizAttempts,
} from "../models/quizAttempts.model";
import { isAdminToken } from "../middlewares/requireAdmin.middleware";
import {
  gradeAnswers,
  gradeQuiz,
  parseAnswers,
  questionsPayloadError,
  readQuestions,
} from "../utils/quizGrading";
import { QuizMode, QuizPayload, QuizQuestion } from "../types/quizes";

const QUIZ_MODES: QuizMode[] = ["practice", "exam"];
const MAX_DURATION_SECONDS = 24 * 60 * 60;

function parseQuizId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** The quiz's questions, or a 404 response when the quiz is missing or broken. */
async function loadQuestions(
  rawId: string,
  res: Response,
): Promise<{ quizId: number; questions: QuizQuestion[] } | null> {
  const quizId = parseQuizId(rawId);
  const quiz = quizId ? await selectQuizById(quizId) : undefined;
  const questions = quiz ? readQuestions(quiz.questions) : null;
  if (!quizId || !questions) {
    res.status(404).send({ message: "Тест не найден" });
    return null;
  }
  return { quizId, questions };
}

export const getQuizes = async (req: Request, res: Response): Promise<void> => {
  try {
    const { recommended } = req.query;
    const quizes = await selectQuizes(recommended as string | undefined);
    res.status(200).send(quizes);
  } catch (err) {
    console.error(err);
    res
      .status(500)
      .send({ message: "Не удалось получить данные. Ошибка сервера!" });
  }
};

/**
 * GET /api/quizes/:id. The correct answers are sent only to admins (the admin
 * panel edits them); everyone else gets them from /check and /attempts.
 */
export const getQuizById = async (
  req: Request<{ id: string }>,
  res: Response
): Promise<void> => {
  try {
    const quizId = parseQuizId(req.params.id);
    const quiz = quizId ? await selectQuizById(quizId) : undefined;
    if (!quiz) {
      res.status(404).send({ message: "Тест не найден" });
      return;
    }
    if (isAdminToken(req.headers.authorization)) {
      res.status(200).send(quiz);
      return;
    }
    const questions = (readQuestions(quiz.questions) ?? []).map(
      ({ correct: _correct, ...question }) => question,
    );
    res.status(200).send({ ...quiz, questions });
  } catch (err) {
    console.error(err);
    res
      .status(500)
      .send({ message: "Не удалось получить данные. Ошибка сервера!" });
  }
};

/**
 * POST /api/quizes/:id/check — { answers: [{ index, answer }] }.
 * Grades the given answers (practice mode, guests' results); saves nothing.
 */
export const checkQuizAnswers = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const loaded = await loadQuestions(req.params.id, res);
    if (!loaded) return;
    const answers = parseAnswers(req.body?.answers, loaded.questions.length);
    if (!answers || answers.length === 0) {
      res.status(400).send({ message: "Неверный формат ответов" });
      return;
    }
    res.status(200).send({ data: { results: gradeAnswers(loaded.questions, answers) } });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: "Ошибка сервера" });
  }
};

/**
 * POST /api/quizes/:id/attempts — { mode, answers: [{ index, answer }], duration }.
 * Grades the whole quiz on the server (unanswered = wrong) and saves the attempt.
 */
export const createQuizAttempt = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).send({ message: "Пользователь не авторизован" });
      return;
    }
    const loaded = await loadQuestions(req.params.id, res);
    if (!loaded) return;

    const { mode, duration } = req.body ?? {};
    const answers = parseAnswers(req.body?.answers, loaded.questions.length);
    if (!answers || !QUIZ_MODES.includes(mode)) {
      res.status(400).send({ message: "Неверный формат ответов" });
      return;
    }
    const durationSeconds =
      typeof duration === "number" && Number.isFinite(duration) && duration >= 0
        ? Math.min(Math.round(duration), MAX_DURATION_SECONDS)
        : null;

    const results = gradeQuiz(loaded.questions, answers);
    const attempt = await insertQuizAttempt(
      userId,
      loaded.quizId,
      mode,
      results,
      durationSeconds,
    );
    const [best] = await selectBestResults(userId, loaded.quizId);
    res.status(201).send({ data: { attempt, results, best: best ?? null } });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: "Не удалось сохранить результат" });
  }
};

/** GET /api/quizes/:id/attempts — the signed-in user's latest attempts and best result. */
export const getQuizAttempts = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const userId = req.user?.id;
    const quizId = parseQuizId(req.params.id);
    if (!userId || !quizId) {
      res.status(400).send({ message: "Неверный id теста" });
      return;
    }
    const [attempts, [best]] = await Promise.all([
      selectQuizAttempts(userId, quizId),
      selectBestResults(userId, quizId),
    ]);
    res.status(200).send({ data: { attempts, best: best ?? null } });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: "Ошибка сервера" });
  }
};

/** GET /api/me/quiz-results — the signed-in user's best result for every quiz taken. */
export const getMyQuizResults = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).send({ message: "Пользователь не авторизован" });
      return;
    }
    res.status(200).send({ data: await selectBestResults(userId) });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: "Ошибка сервера" });
  }
};

export const createQuiz = async (req: Request, res: Response): Promise<void> => {
  try {
    const payload: QuizPayload = req.body;
    const error = questionsPayloadError(payload?.questions);
    if (error) {
      res.status(400).send({ message: error });
      return;
    }
    const quiz = await insertQuizModal(payload);
    res.status(201).send(quiz);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: "Не удалось создать тест. Ошибка сервера!" });
  }
};

export const updateQuiz = async (
  req: Request<{ id: string }>,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const payload: QuizPayload = req.body;
    // also guards against saving a quiz loaded without its correct answers
    const error = questionsPayloadError(payload?.questions);
    if (error) {
      res.status(400).send({ message: error });
      return;
    }
    const quiz = await updateQuizModel(id, payload);
    res.status(200).send(quiz);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: "Не удалось обновить тест. Ошибка сервера!" });
  }
};

export const deleteQuiz = async (
  req: Request<{ id: string }>,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    await deleteQuizModal(id);
    res.status(200).send({ message: "Тест удалён" });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: "Не удалось удалить тест. Ошибка сервера!" });
  }
};
