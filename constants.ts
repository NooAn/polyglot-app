import type { Language, Level } from './types';

export const WORD_INCREMENT = 2;
export const ITERATIONS_PER_TOPIC_PROMPT = 10;

export const SUPPORTED_LEVELS: Level[] = [
  { name: 'A1', description: 'Beginner' },
  { name: 'A2', description: 'Elementary' },
  { name: 'B1', description: 'Intermediate' },
  { name: 'B2', description: 'Upper-Intermediate' },
  { name: 'C1', description: 'Advanced' },
  { name: 'C2', description: 'Proficient' },
];

export const LEVEL_WORD_COUNT_BASE: { [key in Level['name']]: number } = {
  A1: 10,
  A2: 20,
  B1: 30,
  B2: 50,
  C1: 70,
  C2: 90,
};

export const SUPPORTED_LANGUAGES: Language[] = [
  { code: 'arz', name: 'Arabic (Egyptian)' },
  { code: 'afb', name: 'Arabic (Gulf)' },
  { code: 'apc', name: 'Arabic (Levantine)' },
  { code: 'ar', name: 'Arabic (Modern Standard)' },
  { code: 'ary', name: 'Arabic (Moroccan Darija)' },
  { code: 'hy', name: 'Armenian' },
  { code: 'zh', name: 'Chinese' },
  { code: 'en', name: 'English' },
  { code: 'eo', name: 'Esperanto' },
  { code: 'fr', name: 'French' },
  { code: 'ka', name: 'Georgian' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ro', name: 'Romanian' },
  { code: 'ru', name: 'Russian' },
  { code: 'es', name: 'Spanish' },
  { code: 'tt', name: 'Tatar' },
  { code: 'tr', name: 'Turkish' },
  { code: 'uk', name: 'Ukrainian' },
];

export const NON_LATIN_LANGUAGE_CODES = [
  'arz', 'afb', 'apc', 'ar', 'ary', // Arabic variants
  'hy', // Armenian
  'zh', // Chinese
  'ka', // Georgian
  'ja', // Japanese
  'ko', // Korean
  'ru', // Russian
  'tt', // Tatar
  'uk', // Ukrainian
];