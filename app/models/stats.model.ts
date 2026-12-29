import pool from "../db/database";

export interface PlatformStats {
  courses: number;
  lessons: number;
  books: number;
  quizzes: number;
  users: number;
}

/** Real platform counters for the home page. */
export async function selectStats(): Promise<PlatformStats> {
  const result = await pool.query<PlatformStats>(`
    SELECT
      (SELECT COUNT(*) FROM courses)::int AS courses,
      (SELECT COALESCE(SUM(json_array_length(lessons)), 0) FROM courses)::int AS lessons,
      (SELECT COUNT(*) FROM books)::int AS books,
      (SELECT COUNT(*) FROM quizes)::int AS quizzes,
      (SELECT COUNT(*) FROM users)::int AS users
  `);
  return result.rows[0];
}
