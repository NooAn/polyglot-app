
export interface Language {
  code: string;
  name: string;
}

export interface Level {
  name: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
  description: string;
}

export interface Dialogue {
  original: string;
  transliteration?: string;
  translation: string;
}

export enum AppState {
  Idle,
  Loading,
  Ready,
  Error,
  TopicPrompt,
}

export interface TopicState {
  topic: string;
  iteration: number;
  wordCount: number;
  dialogue: Dialogue;
  audioData: string | null;
  isTranslationVisible: boolean;
  hasAudioBeenPlayed: boolean;
  level: Level;
  learningLanguage: Language;
  translationLanguage: Language;
}

export interface History {
  [key: string]: TopicState;
}

export interface GrammarToken {
  term: string;
  transliteration?: string;
  type: string;
  definition: string;
  notes?: string;
}

export interface AlphabetChar {
  char: string;
  transliteration: string;
  name?: string;
}

export interface GrammarAnalysis {
  sentence: string;
  tokens: GrammarToken[];
  overview: string;
  alphabet?: AlphabetChar[];
}
