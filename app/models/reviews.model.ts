import pool from "../db/database";
import { TopReview } from "../types/courses";

/** A review counts as "best" from this rating. */
const MIN_RATING = 4;

/**
 * The best course reviews: rated 4+ with a comment, one per user and course
 * (the highest rated, then the longest, then the latest), best first.
 */
export async function selectTopReviews(limit: number): Promise<TopReview[]> {
  const result = await pool.query<TopReview>(
    `WITH best AS (
       SELECT DISTINCT ON (r.user_id, r.course_id)
              r.id, r.rating, btrim(r.comment) AS comment, r.created_at,
              r.user_id, r.course_id
         FROM course_reviews r
        WHERE r.rating >= $1 AND btrim(coalesce(r.comment, '')) <> ''
        ORDER BY r.user_id, r.course_id,
                 r.rating DESC, length(btrim(r.comment)) DESC, r.created_at DESC
     )
     SELECT b.id, b.rating, b.comment, b.created_at,
            u.username, u.avatar,
            c.name AS course_name, c.slug AS course_slug, c.poster AS course_poster
       FROM best b
       JOIN users u ON u.id = b.user_id
       JOIN courses c ON c.id = b.course_id
      ORDER BY b.rating DESC, length(b.comment) DESC, b.created_at DESC
      LIMIT $2`,
    [MIN_RATING, limit],
  );
  return result.rows;
}
