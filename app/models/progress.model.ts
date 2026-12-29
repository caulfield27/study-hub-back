import pool from "../db/database";
import { AppError } from "../types/common";
import { LessonProgress } from "../types/courses";

/** A lesson counts as watched from this share of its duration on. */
export const COMPLETE_RATIO = 0.95;

const PROGRESS_COLUMNS = `
  lesson_path,
  position_seconds AS position,
  duration_seconds AS duration,
  completed,
  updated_at`;

export async function selectCourseProgress(
  userId: number,
  courseId: number,
): Promise<LessonProgress[]> {
  const result = await pool.query<LessonProgress>(
    `SELECT ${PROGRESS_COLUMNS}
     FROM lesson_progress
     WHERE user_id = $1 AND course_id = $2`,
    [userId, courseId],
  );
  return result.rows;
}

/**
 * Saves the playback position of one lesson. The lesson must belong to the
 * course; once a lesson is completed it stays completed (rewatching it from
 * the start does not reset the checkmark).
 */
export async function upsertLessonProgress(
  userId: number,
  courseId: number,
  lessonPath: string,
  position: number,
  duration: number,
): Promise<LessonProgress> {
  const completed = duration > 0 && position / duration >= COMPLETE_RATIO;

  const result = await pool.query<LessonProgress>(
    `INSERT INTO lesson_progress
       (user_id, course_id, lesson_path, position_seconds, duration_seconds, completed, updated_at)
     SELECT $1, c.id, $3, $4, $5, $6, now()
     FROM courses c
     WHERE c.id = $2
       AND EXISTS (
         SELECT 1 FROM json_array_elements(c.lessons) AS l
         WHERE l->>'path' = $3
       )
     ON CONFLICT (user_id, course_id, lesson_path) DO UPDATE SET
       position_seconds = EXCLUDED.position_seconds,
       duration_seconds = EXCLUDED.duration_seconds,
       completed        = lesson_progress.completed OR EXCLUDED.completed,
       updated_at       = now()
     RETURNING ${PROGRESS_COLUMNS}`,
    [userId, courseId, lessonPath, position, duration, completed],
  );

  if (!result.rowCount) {
    const error = new Error("Урок не найден") as AppError;
    error.status = 404;
    throw error;
  }
  return result.rows[0];
}
