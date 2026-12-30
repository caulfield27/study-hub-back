import { AnswerInput, GradedAnswer, QuizQuestion } from "../types/quizes";

const MAX_ANSWER_LENGTH = 2000;

function isQuestion(value: unknown): value is QuizQuestion {
  const q = value as QuizQuestion;
  return (
    !!q &&
    typeof q === "object" &&
    typeof q.question === "string" &&
    Array.isArray(q.variants) &&
    q.variants.length >= 2 &&
    q.variants.every((v) => typeof v === "string" && v.length > 0) &&
    new Set(q.variants).size === q.variants.length &&
    typeof q.correct === "string" &&
    q.variants.includes(q.correct)
  );
}

/**
 * The quiz questions if they are a well-formed array, otherwise null
 * (some old rows store a truncated JSON string instead of an array).
 */
export function readQuestions(raw: unknown): QuizQuestion[] | null {
  return Array.isArray(raw) && raw.length > 0 && raw.every(isQuestion)
    ? raw
    : null;
}

/** Why a create/update payload's questions are invalid, or null when they are fine. */
export function questionsPayloadError(raw: unknown): string | null {
  if (!Array.isArray(raw) || raw.length === 0) {
    return "Добавьте минимум один вопрос";
  }
  const index = raw.findIndex((q) => !isQuestion(q));
  return index === -1
    ? null
    : `Вопрос ${index + 1}: нужен текст, минимум два разных варианта и правильный ответ из их числа`;
}

/**
 * Validates the answers a client sent: an array of { index, answer } with
 * distinct indexes inside the quiz. Returns null when the shape is wrong.
 */
export function parseAnswers(raw: unknown, total: number): AnswerInput[] | null {
  if (!Array.isArray(raw) || raw.length > total) return null;
  const seen = new Set<number>();
  const answers: AnswerInput[] = [];
  for (const item of raw) {
    const { index, answer } = (item ?? {}) as Partial<AnswerInput>;
    if (
      typeof index !== "number" ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= total ||
      seen.has(index)
    ) {
      return null;
    }
    if (
      answer !== null &&
      (typeof answer !== "string" || answer.length > MAX_ANSWER_LENGTH)
    ) {
      return null;
    }
    seen.add(index);
    answers.push({ index, answer: answer ?? null });
  }
  return answers;
}

/** Grades the given answers only. */
export function gradeAnswers(
  questions: QuizQuestion[],
  answers: AnswerInput[],
): GradedAnswer[] {
  return answers.map(({ index, answer }) => ({
    index,
    answer,
    correct: questions[index].correct,
    isCorrect: answer !== null && answer === questions[index].correct,
  }));
}

/** Grades the whole quiz: a question without an answer counts as wrong. */
export function gradeQuiz(
  questions: QuizQuestion[],
  answers: AnswerInput[],
): GradedAnswer[] {
  const byIndex = new Map(answers.map((a) => [a.index, a.answer]));
  return gradeAnswers(
    questions,
    questions.map((_, index) => ({ index, answer: byIndex.get(index) ?? null })),
  );
}
