export interface Category {
  id: number;
  name: string;
}

export interface Course {
  id: number;
  slug: string;
  poster: string;
  author: string;
  name: string;
  description: string;
  language: string;
  duration: string;
  is_free: boolean;
  price: number;
  rating_avg: number;
  reviews_count: number;
  created_at: Date;
  categories: Category[];
  lessons?: unknown;
}

export interface CourseReview {
  id: number;
  course_id: number;
  user_id: number;
  rating: number;
  comment: string | null;
  created_at: Date;
  username?: string;
}

export interface CourseWithReviews extends Course {
  reviews: CourseReview[];
}

export interface CoursesQuery {
  sort?: string;
  category?: string;
  price?: string;
  rating?: string;
  lang?: string;
}

export interface CourseReviewRequestBody {
  course_id: number;
  user_id: number;
  rating: number;
  comment?: string;
}

export interface NewReview {
  id: number;
  created_at: Date;
}

export interface CourseLesson {
  name: string;
  duration: string;
  path: string;
}

export interface CoursePayload {
  slug: string;
  poster: string;
  name: string;
  author: string;
  description: string;
  language: string;
  duration: string;
  is_free: boolean;
  price: number | null;
  categoryIds: number[];
  lessons: CourseLesson[];
}

export interface LessonProgress {
  lesson_path: string;
  /** seconds */
  position: number;
  /** seconds */
  duration: number;
  completed: boolean;
  updated_at: Date;
}

export interface LessonProgressBody {
  lesson_path?: unknown;
  position?: unknown;
  duration?: unknown;
}

/** A started, unfinished course for the "Continue learning" block. */
export interface ContinueCourse {
  id: number;
  slug: string;
  name: string;
  poster: string;
  author: string;
  lessons_count: number;
  completed_count: number;
  last_watched_at: Date;
  /** 0-based index of the lesson to continue from */
  lesson_index: number;
  lesson_name: string;
}

/** A review shown on the home page, with its author and course. */
export interface TopReview {
  id: number;
  rating: number;
  comment: string;
  created_at: Date;
  username: string;
  avatar: string | null;
  course_name: string;
  course_slug: string;
  course_poster: string | null;
}
