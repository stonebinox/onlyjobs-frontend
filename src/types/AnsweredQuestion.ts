export type AnsweredQuestion = {
  answer: string;
  category: string;
  id: string;
  mode: "text" | "voice";
  question: string;
  skipped?: boolean;
  stale?: boolean;
};
