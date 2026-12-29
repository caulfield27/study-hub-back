import pool from "../db/database";
import { AppError } from "../types/common";
import { ContinueCourse, LessonProgress } from "../types/courses";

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

/**
 * Courses the user has started and not finished, most recently watched first,
 * each with the lesson to continue from:
 *  - the last opened lesson, if it is not finished;
 *  - otherwise the lesson after it;
 *  - otherwise (last lesson of the course done) the first unfinished one.
 */
export async function selectContinueCourses(
  userId: number,
  limit: number,
): Promise<ContinueCourse[]> {
  const result = await pool.query<ContinueCourse>(
    `WITH stats AS (
       SELECT course_id,
              MAX(updated_at) AS last_watched_at,
              COUNT(*) FILTER (WHERE completed)::int AS completed_count
       FROM lesson_progress
       WHERE user_id = $1
       GROUP BY course_id
     ),
     last AS (
       SELECT DISTINCT ON (course_id) course_id, lesson_path, completed
       FROM lesson_progress
       WHERE user_id = $1
       ORDER BY course_id, updated_at DESC
     ),
     positioned AS (
       SELECT c.id, c.slug, c.name, c.poster, c.author, c.lessons,
              json_array_length(c.lessons) AS lessons_count,
              s.completed_count, s.last_watched_at, l.completed AS last_completed,
              (SELECT (e.ord - 1)::int
                 FROM json_array_elements(c.lessons) WITH ORDINALITY AS e(item, ord)
                 WHERE e.item->>'path' = l.lesson_path
                 LIMIT 1) AS last_index,
              (SELECT (e.ord - 1)::int
                 FROM json_array_elements(c.lessons) WITH ORDINALITY AS e(item, ord)
                 WHERE NOT EXISTS (
                   SELECT 1 FROM lesson_progress lp
                   WHERE lp.user_id = $1 AND lp.course_id = c.id
                     AND lp.lesson_path = e.item->>'path' AND lp.completed
                 )
                 ORDER BY e.ord
                 LIMIT 1) AS first_unfinished
       FROM stats s
       JOIN last l USING (course_id)
       JOIN courses c ON c.id = s.course_id
     ),
     targeted AS (
       SELECT *,
              CASE
                WHEN last_index IS NULL THEN first_unfinished
                WHEN NOT last_completed THEN last_index
                WHEN last_index + 1 < lessons_count THEN last_index + 1
                ELSE first_unfinished
              END AS lesson_index
       FROM positioned
     )
     SELECT id, slug, name, poster, author, lessons_count, completed_count,
            last_watched_at, lesson_index,
            lessons -> lesson_index ->> 'name' AS lesson_name
     FROM targeted
     WHERE first_unfinished IS NOT NULL AND lesson_index IS NOT NULL
     ORDER BY last_watched_at DESC
     LIMIT $2`,
    [userId, limit],
  );
  return result.rows;
}
