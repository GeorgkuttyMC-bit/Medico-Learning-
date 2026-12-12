export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface VocabularyItem {
  termDe: string;
  termEn: string;
  note: string;
}

export interface StudySection {
  germanText: string;
  englishTranslation: string;
  germanExplanation: string;
  englishExplanation: string;
  keyVocabulary?: VocabularyItem[];
}

export interface StudyQA {
  questionDe: string;
  questionEn: string;
  answerDe: string;
  answerEn: string;
}

export interface QuizOption {
  textDe: string;
  textEn: string;
}

export interface StudyQuizQuestion {
  questionDe: string;
  questionEn: string;
  options: QuizOption[];
  correctIndex: number;
  explanationDe: string;
  explanationEn: string;
}

export interface StudyMaterial {
  title: string;
  cefrLevel: CefrLevel | string;
  summaryDe?: string;
  summaryEn?: string;
  sections: StudySection[];
  qaList: StudyQA[];
  quizList?: StudyQuizQuestion[];
}

export type InputSourceType = 'file' | 'url' | 'text';

export interface SavedStudySession {
  id: string;
  createdAt: string;
  sourceType: InputSourceType;
  sourceLabel: string;
  sourceUrl?: string;
  material: StudyMaterial;
}

export const CEFR_DESCRIPTIONS: Record<string, string> = {
  A1: 'Beginner',
  A2: 'Elementary',
  B1: 'Intermediate',
  B2: 'Upper Intermediate',
  C1: 'Advanced',
  C2: 'Mastery',
};
