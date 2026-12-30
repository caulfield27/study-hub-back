-- Quiz attempts of signed-in users. Answers are graded on the server; `answers`
-- keeps what was answered: [{ index, answer, isCorrect }], where `index` is the
-- question's position in quizes.questions.
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id               SERIAL      PRIMARY KEY,
  user_id          INTEGER     NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
  quiz_id          INTEGER     NOT NULL REFERENCES quizes(id) ON DELETE CASCADE,
  mode             TEXT        NOT NULL CHECK (mode IN ('practice', 'exam')),
  correct_count    INTEGER     NOT NULL CHECK (correct_count >= 0),
  total            INTEGER     NOT NULL CHECK (total > 0 AND correct_count <= total),
  duration_seconds INTEGER     CHECK (duration_seconds >= 0),
  answers          JSONB       NOT NULL DEFAULT '[]'::jsonb,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS quiz_attempts_user_quiz_idx
  ON quiz_attempts (user_id, quiz_id, created_at DESC);
