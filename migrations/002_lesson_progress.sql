-- Video lesson watch progress per user.
-- A lesson is identified by its `path` inside courses.lessons (unique per course).
CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id          INTEGER     NOT NULL REFERENCES users(id)   ON DELETE CASCADE,
  course_id        INTEGER     NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  lesson_path      TEXT        NOT NULL,
  position_seconds REAL        NOT NULL DEFAULT 0 CHECK (position_seconds >= 0),
  duration_seconds REAL        NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  completed        BOOLEAN     NOT NULL DEFAULT false,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, course_id, lesson_path)
);
