import pool from "../db/database";
import {
  GradedAnswer,
  QuizAttempt,
  QuizBestResult,
  QuizMode,
} from "../types/quizes";

/** A quiz counts as passed from this share of correct answers. */
export const PASS_RATIO = 0.7;

const HISTORY_LIMIT = 10;

export async function insertQuizAttempt(
  userId: number,
  quizId: number,
  mode: QuizMode,
  graded: GradedAnswer[],
  durationSeconds: number | null,
): Promise<QuizAttempt> {
  const correctCount = graded.filter((a) => a.isCorrect).length;
  const answered = graded
    .filter((a) => a.answer !== null)
    .map(({ index, answer, isCorrect }) => ({ index, answer, isCorrect }));

  const result = await pool.query<QuizAttempt>(
    `INSERT INTO quiz_attempts
       (user_id, quiz_id, mode, correct_count, total, duration_seconds, answers)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, quiz_id, mode, correct_count, total, duration_seconds, created_at`,
    [
      userId,
      quizId,
      mode,
      correctCount,
      graded.length,
      durationSeconds,
      JSON.stringify(answered),
    ],
  );
  return result.rows[0];
}

/** The latest attempts at one quiz, newest first. */
export async function selectQuizAttempts(
  userId: number,
  quizId: number,
): Promise<QuizAttempt[]> {
  const result = await pool.query<QuizAttempt>(
    `SELECT id, quiz_id, mode, correct_count, total, duration_seconds, created_at
       FROM quiz_attempts
      WHERE user_id = $1 AND quiz_id = $2
      ORDER BY created_at DESC
      LIMIT $3`,
    [userId, quizId, HISTORY_LIMIT],
  );
  return result.rows;
}

/**
 * The best attempt per quiz (by share of correct answers, then the latest),
 * with the number of attempts and the date of the last one.
 */
export async function selectBestResults(
  userId: number,
  quizId?: number,
): Promise<QuizBestResult[]> {
  const result = await pool.query<QuizBestResult>(
    `WITH ranked AS (
       SELECT quiz_id, correct_count, total, created_at,
              ROW_NUMBER() OVER (
                PARTITION BY quiz_id
                ORDER BY correct_count::float / total DESC, created_at DESC
              ) AS rn,
              COUNT(*) OVER (PARTITION BY quiz_id)::int AS attempts,
              MAX(created_at) OVER (PARTITION BY quiz_id) AS last_attempt_at
         FROM quiz_attempts
        WHERE user_id = $1 AND ($2::int IS NULL OR quiz_id = $2)
     )
     SELECT r.quiz_id,
            q.name,
            q.img,
            q.complexity,
            r.correct_count AS best_correct,
            r.total,
            r.attempts,
            (r.correct_count::float / r.total >= $3) AS passed,
            r.last_attempt_at
       FROM ranked r
       JOIN quizes q ON q.id = r.quiz_id
      WHERE r.rn = 1
      ORDER BY r.last_attempt_at DESC`,
    [userId, quizId ?? null, PASS_RATIO],
  );
  return result.rows;
}
