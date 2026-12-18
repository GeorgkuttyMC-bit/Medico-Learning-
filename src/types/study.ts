export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface VocabularyItem {
  termDe: string;
  termEn: string;
  termMl?: string;
  note: string;
}

export interface StudySection {
  germanText: string;
  englishTranslation: string;
  malayalamTranslation?: string;
  germanExplanation: string;
  englishExplanation: string;
  malayalamExplanation?: string;
  keyVocabulary?: VocabularyItem[];
}

export interface StudyQA {
  questionDe: string;
  questionEn: string;
  questionMl?: string;
  answerDe: string;
  answerEn: string;
  answerMl?: string;
}

export interface QuizOption {
  textDe: string;
  textEn: string;
  textMl?: string;
}

export interface StudyQuizQuestion {
  questionDe: string;
  questionEn: string;
  questionMl?: string;
  options: QuizOption[];
  correctIndex: number;
  explanationDe: string;
  explanationEn: string;
  explanationMl?: string;
}

export type ExamQuestionType = 'short_answer' | 'fill_blank' | 'true_false' | 'written_response';

export interface ExamQuestion {
  promptDe: string;
  promptEn: string;
  promptMl?: string;
  marks: number;
  questionType: ExamQuestionType | string;
  modelAnswerDe: string;
  modelAnswerEn: string;
  modelAnswerMl?: string;
}

export interface ExamPart {
  partTitleDe: string;
  partTitleEn: string;
  partTitleMl?: string;
  instructionsDe: string;
  instructionsEn: string;
  instructionsMl?: string;
  marks: number;
  questions: ExamQuestion[];
}

export interface ExamPaper {
  examTitleDe: string;
  examTitleEn: string;
  examTitleMl?: string;
  instructionsDe: string;
  instructionsEn: string;
  instructionsMl?: string;
  durationMinutes: number;
  totalMarks: number;
  parts: ExamPart[];
}

export interface PresentationSlide {
  slideNumber: number;
  category: string;
  titleDe: string;
  titleEn: string;
  titleMl?: string;
  bulletsDe: string[];
  bulletsEn: string[];
  bulletsMl?: string[];
  takeawayDe: string;
  takeawayEn: string;
  takeawayMl?: string;
  speakerNotes: string;
}

export interface PresentationDeck {
  deckTitleDe: string;
  deckTitleEn: string;
  deckTitleMl?: string;
  subtitleDe: string;
  subtitleEn: string;
  subtitleMl?: string;
  slides: PresentationSlide[];
}

export type ExportScope = 'all' | 'study' | 'quiz' | 'exam';

export type FreeModelPreference =
  | 'auto'
  | 'gemini-3.1-flash-lite'
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-hydrogen';

export type VoiceOverMode = 'bilingual' | 'de' | 'en';

export interface AgentModelMeta {
  modelUsed: string;
  attemptedModels: string[];
  fallbackUsed: boolean;
}

export type AgentExecutionStatus = 'running' | 'completed' | 'error' | 'skipped';

export interface AgentExecutionEntry {
  id: string;
  timestamp: string;
  agentName: string;
  modelOrEngine: string;
  action: string;
  status: AgentExecutionStatus;
  durationMs?: number;
  summary: string;
  details?: string[];
}

export interface StudyMaterial {
  title: string;
  cefrLevel: CefrLevel | string;
  summaryDe?: string;
  summaryEn?: string;
  summaryMl?: string;
  sections: StudySection[];
  qaList: StudyQA[];
  quizList?: StudyQuizQuestion[];
  examPaper?: ExamPaper;
  presentationDeck?: PresentationDeck;
  _meta?: AgentModelMeta;
}

export interface AgentDeliverables {
  studyMaterials: boolean;
  quizzes: boolean;
  examPaper: boolean;
  presentationDeck: boolean;
  voiceOverEnabled: boolean;
  voiceOverMode: VoiceOverMode;
  goal: string;
  modelPreference: FreeModelPreference;
}

export type InputSourceType = 'file' | 'url' | 'text';

export interface SavedStudySession {
  id: string;
  createdAt: string;
  sourceType: InputSourceType;
  sourceLabel: string;
  sourceUrl?: string;
  goal?: string;
  material: StudyMaterial;
  executionLog?: AgentExecutionEntry[];
}

export const CEFR_DESCRIPTIONS: Record<string, string> = {
  A1: 'Beginner',
  A2: 'Elementary',
  B1: 'Intermediate',
  B2: 'Upper Intermediate',
  C1: 'Advanced',
  C2: 'Mastery',
};
