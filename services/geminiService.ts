import { GoogleGenAI, Type, Modality } from "@google/genai";
import { NON_LATIN_LANGUAGE_CODES } from "../constants";
import type { Language, Dialogue, Level, GrammarAnalysis } from '../types';

export const API_KEY_ERROR_CODE = 'API_KEY_NEEDED';

export const generateDialogue = async (
  learningLanguage: Language,
  translationLanguage: Language,
  topic: string,
  wordCount: number,
  level: Level
): Promise<Dialogue | { error: string }> => {
  const needsTransliteration = NON_LATIN_LANGUAGE_CODES.includes(learningLanguage.code);
  
  const isArabic = learningLanguage.code.startsWith('ar');
  const arabicGrammarRule = isArabic 
    ? `
    Important Arabic Grammar Rule:
    - Speaker A is male.
    - Speaker B is female.
    - Ensure the dialogue uses correct gendered grammar. For example, when Speaker A (male) addresses Speaker B (female), use the appropriate feminine forms of verbs, pronouns, and adjectives, and vice versa.
    ` 
    : '';

  const prompt = `
    You are an AI language tutor. Your task is to generate a dialogue for a language learner.
    
    **Crucial Requirement: The dialogue MUST be tailored to the ${level.name} (${level.description}) CEFR level.**
    This means:
    - A1/A2: Use basic vocabulary, simple present tense, short sentences.
    - B1/B2: Introduce more tenses (past, future), compound sentences, and more nuanced vocabulary.
    - C1/C2: Use complex sentence structures, idiomatic expressions, and advanced vocabulary.
    
    Instructions:
    1.  Target Language for Dialogue: ${learningLanguage.name}
    2.  Target Language for Translation: ${translationLanguage.name}
    3.  Topic: "${topic}"
    4.  Total unique words in the target language dialogue: Approximately ${wordCount} words. This is a guideline for length, not a strict rule.
    5.  Dialogue Format: The dialogue is between two speakers, "A" (male) and "B" (female). The dialogue must be natural and relevant to the topic. 
        Crucially, each speaker's turn MUST be on a new line. 
        **DO NOT** include speaker labels like "A:" or "B:" or names. Just provide the raw spoken text on each line.
        
        Example Output Format:
        Hello.
        Hi, how are you?
        I am good, thanks.
        
        This new-line formatting must be strictly applied to the main dialogue, the translation, and the transliteration (if applicable).
    ${arabicGrammarRule}
    ${needsTransliteration ? `6.  Transliteration: Provide a simple, easy-to-read Latin (romanized) transliteration of the dialogue in ${learningLanguage.name}.` : ''}
    7.  Translation: Provide a natural-sounding translation of the generated dialogue into ${translationLanguage.name}.
    8.  Output Format: Respond with a JSON object. Do not include any other text, formatting, or markdown backticks.
    `;
    
  const properties: any = {
    dialogue: {
      type: Type.STRING,
      description: `The dialogue in ${learningLanguage.name}, with each speaker on a new line separated by '\\n'. Do NOT use labels like "A:" or "B:".`,
    },
    translation: {
      type: Type.STRING,
      description: `The translation of the dialogue in ${translationLanguage.name}, with each speaker on a new line separated by '\\n'.`,
    },
  };
  const required = ['dialogue', 'translation'];

  if (needsTransliteration) {
    properties.transliteration_latin = {
      type: Type.STRING,
      description: `The Latin transliteration of the dialogue in ${learningLanguage.name}, with each speaker on a new line separated by '\\n'.`,
    };
    required.push('transliteration_latin');
  }

  const responseSchema = {
    type: Type.OBJECT,
    properties,
    required,
  };

  try {
    if (!process.env.API_KEY) {
      return { error: API_KEY_ERROR_CODE };
    }
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        temperature: 0.8,
        topP: 0.95,
        responseMimeType: "application/json",
        responseSchema,
      },
    });
    
    const jsonText = response.text.trim();
    const parsed = JSON.parse(jsonText);

    // Sanitize the output to replace literal '\\n' with actual newlines
    const sanitize = (text: string | undefined): string | undefined => {
        return text ? text.replace(/\\n/g, '\n') : undefined;
    }

    return {
      original: sanitize(parsed.dialogue) || '',
      transliteration: sanitize(parsed.transliteration_latin),
      translation: sanitize(parsed.translation) || '',
    };

  } catch (error) {
    console.error("Error generating dialogue:", error);
    if (error instanceof Error) {
        if (error.message.includes("API_KEY_INVALID") || error.message.includes("API key not valid")) {
            return { error: API_KEY_ERROR_CODE };
        }
        return { error: `Error: Could not generate dialogue. ${error.message}` };
    }
    return { error: "Error: An unknown error occurred while generating the dialogue." };
  }
};


export const generateSpeech = async (text: string): Promise<string | { error: string }> => {
  try {
    if (!text || text.trim() === '') {
      throw new Error("Input text for speech generation is empty.");
    }
    if (!process.env.API_KEY) {
      return { error: API_KEY_ERROR_CODE };
    }

    // Since the text no longer has labels, we must manually inject them for the TTS model
    // to correctly distinguish between Speaker A (Male) and Speaker B (Female).
    const lines = text.split('\n').filter(line => line.trim() !== '');
    const labeledText = lines.map((line, index) => {
        const speaker = index % 2 === 0 ? 'A' : 'B';
        return `${speaker}: ${line}`;
    }).join('\n');

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const ttsPrompt = `TTS the following conversation between A and B:\n${labeledText}`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: ttsPrompt }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                    {
                        speaker: 'A', // Male speaker
                        voiceConfig: {
                          prebuiltVoiceConfig: { voiceName: 'Kore' }
                        }
                    },
                    {
                        speaker: 'B', // Female speaker
                        voiceConfig: {
                          prebuiltVoiceConfig: { voiceName: 'Puck' }
                        }
                    }
              ]
            }
        }
      }
    });

    if (response.promptFeedback?.blockReason) {
      throw new Error(`Request was blocked due to ${response.promptFeedback.blockReason}. ${response.promptFeedback.blockReasonMessage ?? ''}`);
    }

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    
    if (!base64Audio) {
      const finishReason = response.candidates?.[0]?.finishReason;
      const safetyRatings = response.candidates?.[0]?.safetyRatings;
      let reason = "The API returned an empty response.";

      if (finishReason && finishReason !== 'STOP') {
        reason = `Generation stopped unexpectedly. Reason: ${finishReason}.`;
      }
      
      if (safetyRatings?.some(r => r.blocked === true)) {
         reason += ` Content may have been blocked by safety settings.`;
      }
      
      throw new Error(`No audio data was returned from the API. ${reason}`);
    }
    return base64Audio;
  } catch (error) {
    console.error("Error generating speech:", error);
    if (error instanceof Error) {
        if (error.message.includes("API_KEY_INVALID") || error.message.includes("API key not valid")) {
            return { error: API_KEY_ERROR_CODE };
        }
        return { error: `Error: Could not generate audio. ${error.message}` };
    }
    return { error: "Error: An unknown error occurred while generating audio." };
  }
}

export const translateText = async (
  textToTranslate: string,
  sourceLanguage: Language,
  targetLanguage: Language
): Promise<{ translation: string } | { error: string }> => {
  const prompt = `
    Translate the following text from ${sourceLanguage.name} to ${targetLanguage.name}.
    The text is a dialogue between speaker "A" and "B". Preserve the new-line format for each speaker.
    Provide only the translated text, without any additional comments, explanations, or formatting.
    Do NOT add "A:" or "B:" labels.

    Text to translate:
    "${textToTranslate}"
  `;

  try {
    if (!process.env.API_KEY) {
      return { error: API_KEY_ERROR_CODE };
    }
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        temperature: 0.2,
      },
    });

    const translation = response.text.trim();
    return { translation };

  } catch (error) {
    console.error("Error translating text:", error);
    if (error instanceof Error) {
        if (error.message.includes("API_KEY_INVALID") || error.message.includes("API key not valid")) {
            return { error: API_KEY_ERROR_CODE };
        }
        return { error: `Error: Could not translate text. ${error.message}` };
    }
    return { error: "Error: An unknown error occurred while translating the text." };
  }
};


export const generateTopicSuggestions = async (
  learningLanguage: Language,
  currentTopic: string
): Promise<string[] | { error: string }> => {
  const prompt = `
    You are an AI language learning assistant.
    Generate a list of exactly 4 diverse and interesting topics for a beginner learning ${learningLanguage.name}.
    The user's current topic is "${currentTopic}". Provide related but distinct topics that would be a logical next step.
    For example, if the current topic is "ordering coffee", good suggestions might be "paying the bill", "visiting a bakery", or "making small talk with the barista".
    Avoid overly generic topics like 'greetings' or 'weather'.
    Keep topic names concise (2-3 words).
    Respond with a JSON object.
  `;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      topics: {
        type: Type.ARRAY,
        description: "An array of 4 topic suggestions as strings.",
        items: {
          type: Type.STRING,
        },
      },
    },
    required: ['topics'],
  };

  try {
    if (!process.env.API_KEY) {
      return { error: API_KEY_ERROR_CODE };
    }
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        temperature: 0.9,
        responseMimeType: "application/json",
        responseSchema,
      },
    });

    const jsonText = response.text.trim();
    const parsed = JSON.parse(jsonText);
    
    if (parsed.topics && Array.isArray(parsed.topics)) {
        return parsed.topics;
    }
    return { error: "Invalid format for topic suggestions." };

  } catch (error) {
    console.error("Error generating topic suggestions:", error);
    if (error instanceof Error) {
        if (error.message.includes("API_KEY_INVALID") || error.message.includes("API key not valid")) {
            return { error: API_KEY_ERROR_CODE };
        }
        return { error: `Error: Could not get suggestions. ${error.message}` };
    }
    return { error: "Error: An unknown error occurred while getting suggestions." };
  }
};

export const generateGrammarAnalysis = async (
  sentence: string,
  language: Language,
  level: Level
): Promise<GrammarAnalysis | { error: string }> => {
  const needsTransliteration = NON_LATIN_LANGUAGE_CODES.includes(language.code);
  const needsAlphabetTable = ['ka'].includes(language.code) || language.code.startsWith('ar') || ['ary', 'afb', 'apc', 'arz'].includes(language.code);

  const prompt = `
    Analyze the grammar of the following sentence in ${language.name} for a student at level ${level.name} (${level.description}).
    
    Sentence: "${sentence}"
    
    1. Provide a breakdown of key words or phrases (tokens), explaining their grammatical role and meaning in this specific context.
       ${needsTransliteration ? 'Include a simple Latin (romanized) transliteration for each token.' : ''}
    2. Provide a brief overall explanation of the sentence structure.
    ${needsAlphabetTable ? '3. List the unique alphabet characters (letters) used in this sentence to help the student read. Include the character, its name, and its sound (transliteration).' : ''}
    
    Respond in JSON format with the following schema:
    {
      "sentence": "${sentence}",
      "tokens": [
        { 
            "term": "word", 
            ${needsTransliteration ? '"transliteration": "latin script representation",' : ''}
            "type": "part of speech/grammar", 
            "definition": "meaning", 
            "notes": "optional grammar notes" 
        }
      ],
      "overview": "Brief explanation of the sentence structure.",
      ${needsAlphabetTable ? '"alphabet": [{ "char": "Letter", "name": "Name of letter", "transliteration": "sound" }]' : ''}
    }
  `;
  
  const tokenProperties: any = {
    term: { type: Type.STRING },
    type: { type: Type.STRING },
    definition: { type: Type.STRING },
    notes: { type: Type.STRING, nullable: true },
  };

  const tokenRequired = ['term', 'type', 'definition'];

  if (needsTransliteration) {
    tokenProperties.transliteration = { type: Type.STRING };
    tokenRequired.push('transliteration');
  }

  const schemaProperties: any = {
      sentence: { type: Type.STRING },
      tokens: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: tokenProperties,
          required: tokenRequired,
        }
      },
      overview: { type: Type.STRING },
  };
  
  const schemaRequired = ['sentence', 'tokens', 'overview'];

  if (needsAlphabetTable) {
    schemaProperties.alphabet = {
        type: Type.ARRAY,
        items: {
            type: Type.OBJECT,
            properties: {
                char: { type: Type.STRING },
                name: { type: Type.STRING },
                transliteration: { type: Type.STRING },
            },
            required: ['char', 'transliteration']
        }
    };
    schemaRequired.push('alphabet');
  }
  
  const responseSchema = {
    type: Type.OBJECT,
    properties: schemaProperties,
    required: schemaRequired,
  };

  try {
    if (!process.env.API_KEY) {
      return { error: API_KEY_ERROR_CODE };
    }
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        temperature: 0.5,
        responseMimeType: "application/json",
        responseSchema,
      },
    });

    return JSON.parse(response.text.trim()) as GrammarAnalysis;
  } catch (error) {
    console.error("Error generating grammar analysis:", error);
    if (error instanceof Error) {
       if (error.message.includes("API_KEY_INVALID") || error.message.includes("API key not valid")) {
            return { error: API_KEY_ERROR_CODE };
        }
       return { error: `Error: Could not analyze grammar. ${error.message}` };
    }
    return { error: "Error: An unknown error occurred." };
  }
};