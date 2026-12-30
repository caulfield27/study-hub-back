export interface QuizSummary {
  id: number;
  name: string;
  complexity: string;
  img: string;
  lang: string;
  recommended: boolean;
}

export interface Quiz {
  id: number;
  name: string;
  complexity: string;
  img: string;
  lang: string;
  recommended: boolean;
  questions: unknown;
  [key: string]: unknown;
}

export interface QuizQuestion {
  id: number;
  question: string;
  variants: string[];
  correct: string;
}

/** A question as the public API returns it: without the correct answer. */
export type PublicQuizQuestion = Omit<QuizQuestion, "correct">;

export interface QuizPayload {
  name: string;
  complexity: number;
  img: string;
  lang: string;
  recommended: boolean;
  questions: unknown;
}

export type QuizMode = "practice" | "exam";

/** One answer sent by the client; `index` is the question's position in the quiz. */
export interface AnswerInput {
  index: number;
  answer: string | null;
}

export interface GradedAnswer {
  index: number;
  answer: string | null;
  correct: string;
  isCorrect: boolean;
}

export interface QuizAttempt {
  id: number;
  quiz_id: number;
  mode: QuizMode;
  correct_count: number;
  total: number;
  duration_seconds: number | null;
  created_at: Date;
}

/** The signed-in user's best attempt at a quiz. */
export interface QuizBestResult {
  quiz_id: number;
  name: string;
  img: string;
  complexity: number;
  best_correct: number;
  total: number;
  attempts: number;
  passed: boolean;
  last_attempt_at: Date;
}
