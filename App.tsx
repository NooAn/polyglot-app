import React, { useState, useCallback, useRef, useEffect } from 'react';
import { generateDialogue, generateSpeech, translateText, API_KEY_ERROR_CODE } from './services/geminiService';
import { TopicModal } from './components/TopicModal';
import { TopicChangeModal } from './components/TopicChangeModal';
import { HistoryPanel } from './components/HistoryPanel';
import { GrammarAnalysisModal } from './components/GrammarAnalysisModal';
import { GeneratingDialogueAnimation } from './components/GeneratingDialogueAnimation';
import { LoadingSpinner, NextArrowIcon, LanguageIcon, SpeakerWaveIcon, EyeIcon, EyeSlashIcon, HistoryIcon, XIcon, SignalIcon, DownloadIcon, BookOpenIcon } from './components/icons';
import { WORD_INCREMENT, ITERATIONS_PER_TOPIC_PROMPT, SUPPORTED_LANGUAGES, SUPPORTED_LEVELS, LEVEL_WORD_COUNT_BASE } from './constants';
import { AppState } from './types';
import type { Language, Dialogue, History, TopicState, Level } from './types';

// Audio decoding helpers
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length;
  const buffer = ctx.createBuffer(1, frameCount, 24000); // 1 channel, 24000 sample rate

  const channelData = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    channelData[i] = dataInt16[i] / 32768.0;
  }
  return buffer;
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

function createWavBlob(pcmData: Uint8Array, sampleRate: number = 24000): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = pcmData.length;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  // RIFF chunk descriptor
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');

  // fmt sub-chunk
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // Subchunk1Size (16 for PCM)
  view.setUint16(20, 1, true); // AudioFormat (1 for PCM)
  view.setUint16(22, numChannels, true); // NumChannels
  view.setUint32(24, sampleRate, true); // SampleRate
  view.setUint32(28, byteRate, true); // ByteRate
  view.setUint16(32, blockAlign, true); // BlockAlign
  view.setUint16(34, bitsPerSample, true); // BitsPerSample

  // data sub-chunk
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  // Write PCM data
  const pcmBytes = new Uint8Array(buffer, 44);
  pcmBytes.set(pcmData);

  return new Blob([buffer], { type: 'audio/wav' });
}

const HISTORY_STORAGE_KEY = 'polyglot_progress_history';

const initialDialogue: Dialogue = {
  original: 'Welcome to Polyglot Progress!\n\nSelect a language and a translation language, then click "Start Learning" to begin.',
  translation: 'Welcome to Polyglot Progress!\n\nSelect a language and a translation language, then click "Start Learning" to begin.'
};

const generateHistoryKey = (topic: string, lang: Language, lvl: Level): string => {
  return `${topic.toLowerCase()}|${lang.code}|${lvl.name}`;
};

export default function App() {
  const [appState, setAppState] = useState<AppState>(AppState.Idle);
  const [dialogue, setDialogue] = useState<Dialogue>(initialDialogue);
  const [error, setError] = useState<string | null>(null);
  
  const [iteration, setIteration] = useState<number>(0);
  const [wordCount, setWordCount] = useState<number>(LEVEL_WORD_COUNT_BASE.A1);
  const [topic, setTopic] = useState<string>('greetings');
  const [level, setLevel] = useState<Level>(SUPPORTED_LEVELS[0]);
  
  const [learningLanguage, setLearningLanguage] = useState<Language>(SUPPORTED_LANGUAGES.find(l => l.code === 'ar') || SUPPORTED_LANGUAGES[0]);
  const [translationLanguage, setTranslationLanguage] = useState<Language>(SUPPORTED_LANGUAGES.find(l => l.code === 'en') || SUPPORTED_LANGUAGES[1]);
  
  const [audioData, setAudioData] = useState<string | null>(null);
  const [isAudioLoading, setIsAudioLoading] = useState<boolean>(false);
  const [isTranslationVisible, setIsTranslationVisible] = useState<boolean>(false);
  const [isTranslationLoading, setIsTranslationLoading] = useState<boolean>(false);
  const [hasAudioBeenPlayed, setHasAudioBeenPlayed] = useState<boolean>(true); // True for welcome message
  const [isTopicChangeModalOpen, setIsTopicChangeModalOpen] = useState(false);
  
  const [history, setHistory] = useState<History>({});
  const [isHistoryPanelOpen, setIsHistoryPanelOpen] = useState<boolean>(false);
  
  // Grammar Modal State
  const [isGrammarModalOpen, setIsGrammarModalOpen] = useState(false);
  const [selectedSentence, setSelectedSentence] = useState('');

  const [isAudioFeatureAvailable, setIsAudioFeatureAvailable] = useState<boolean>(true);
  const [showAudioErrorBanner, setShowAudioErrorBanner] = useState<boolean>(false);

  const [isKeyNeeded, setIsKeyNeeded] = useState(false);
  
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const checkKey = async () => {
      if (typeof window.aistudio?.hasSelectedApiKey === 'function') {
        if (!await window.aistudio.hasSelectedApiKey()) {
          setIsKeyNeeded(true);
        }
      }
    };
    checkKey();
  }, []);

  // Load history from localStorage on initial render
  useEffect(() => {
    try {
      const savedHistory = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (savedHistory) {
        setHistory(JSON.parse(savedHistory));
      }
    } catch (e) {
      console.error("Failed to load history from localStorage:", e);
    }
  }, []);

  // Save history to localStorage whenever it changes
  useEffect(() => {
    try {
      if (Object.keys(history).length > 0) {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
      } else {
        localStorage.removeItem(HISTORY_STORAGE_KEY);
      }
    } catch (e) {
      console.error("Failed to save history to localStorage:", e);
    }
  }, [history]);

  useEffect(() => {
    // Ensure translation language is not the same as learning language
    if (learningLanguage.code === translationLanguage.code) {
      const newTranslationLang = SUPPORTED_LANGUAGES.find(l => l.code !== learningLanguage.code);
      if (newTranslationLang) {
        setTranslationLanguage(newTranslationLang);
      }
    }
  }, [learningLanguage, translationLanguage.code]);

  const getWordCountForState = useCallback((currentLevel: Level, currentIteration: number): number => {
    const base = LEVEL_WORD_COUNT_BASE[currentLevel.name];
    if (currentIteration <= 1) {
      return base;
    }
    // Increment word count for each iteration after the first one
    return base + (currentIteration - 1) * WORD_INCREMENT;
  }, []);

  const handleApiKeyError = () => {
    setIsKeyNeeded(true);
    setError("Please select a valid API key to continue.");
    setAppState(AppState.Error);
  };

  const handleGeneration = useCallback(async (currentTopic: string, currentWordCount: number, currentIteration: number) => {
    setAppState(AppState.Loading);
    setError(null);
    setAudioData(null);
    setHasAudioBeenPlayed(false);
    setTopic(currentTopic);
    
    const result = await generateDialogue(learningLanguage, translationLanguage, currentTopic, currentWordCount, level);
    
    if ('error' in result) {
      if (result.error === API_KEY_ERROR_CODE) {
        handleApiKeyError();
        return;
      }
      setError(result.error);
      setAppState(AppState.Error);
    } else {
      setDialogue(result);
      setIteration(currentIteration);
      setWordCount(currentWordCount);
      setAppState(AppState.Ready);

      // Graceful Degradation: If audio feature was previously disabled, keep it that way.
      if (!isAudioFeatureAvailable) {
        setHasAudioBeenPlayed(true); // Bypass listening check
        setIsAudioLoading(false);
        return;
      }
      
      // Generate audio
      setIsAudioLoading(true);
      const audioResult = await generateSpeech(result.original);
      let newAudioData: string | null = null;

      if (typeof audioResult === 'object' && audioResult.error) {
         if (audioResult.error === API_KEY_ERROR_CODE) {
           handleApiKeyError();
           return;
         }
        console.error(audioResult.error);
        setAudioData(null);
        if (audioResult.error.includes("service may not be available")) {
          setIsAudioFeatureAvailable(false);
          setShowAudioErrorBanner(true);
          setHasAudioBeenPlayed(true); 
        }
      } else if (typeof audioResult === 'string') {
        newAudioData = audioResult;
        setAudioData(audioResult);
      }
      setIsAudioLoading(false);

      // Save the complete state for this topic to history
      const newTopicState: TopicState = {
        topic: currentTopic,
        iteration: currentIteration,
        wordCount: currentWordCount,
        dialogue: result,
        audioData: newAudioData,
        isTranslationVisible: isTranslationVisible,
        hasAudioBeenPlayed: false,
        level: level,
        learningLanguage: learningLanguage,
        translationLanguage: translationLanguage,
      };
      
      const historyKey = generateHistoryKey(currentTopic, learningLanguage, level);
      setHistory(prevHistory => ({
        ...prevHistory,
        [historyKey]: newTopicState
      }));
    }
  }, [learningLanguage, translationLanguage, isTranslationVisible, isAudioFeatureAvailable, level]);

  const handlePlayAudio = async () => {
    if (!audioData) return;

    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    
    const audioContext = audioContextRef.current;
    if (audioContext.state === 'suspended') {
        await audioContext.resume();
    }

    try {
        const decodedBytes = decode(audioData);
        const audioBuffer = await decodeAudioData(decodedBytes, audioContext);
        const source = audioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioContext.destination);
        source.start();
        source.onended = () => {
            setHasAudioBeenPlayed(true);
        };
    } catch(e) {
        console.error("Error playing audio:", e);
    }
  };

  const handleDownloadAudio = useCallback(() => {
    if (!audioData) return;
    try {
      const pcmBytes = decode(audioData);
      const wavBlob = createWavBlob(pcmBytes);
      const url = URL.createObjectURL(wavBlob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = `polyglot_dialogue_${learningLanguage.code}_${topic.replace(/\s+/g, '_')}_${iteration}.wav`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (e) {
      console.error("Error downloading audio:", e);
    }
  }, [audioData, iteration, learningLanguage, topic]);

  const resetState = useCallback((levelForReset?: Level) => {
    const resetLevel = levelForReset || level;
    setAppState(AppState.Idle);
    setDialogue(initialDialogue);
    setIteration(0);
    setWordCount(LEVEL_WORD_COUNT_BASE[resetLevel.name]);
    setTopic('greetings');
    setError(null);
    setAudioData(null);
    setIsTranslationVisible(false);
    setHasAudioBeenPlayed(true);
  }, [level]);

  const handleNext = () => {
    if (isKeyNeeded) return;
    const nextIteration = iteration + 1;
    if (nextIteration > 0 && nextIteration % ITERATIONS_PER_TOPIC_PROMPT === 0) {
      setAppState(AppState.TopicPrompt);
    } else {
      const nextWordCount = getWordCountForState(level, nextIteration);
      handleGeneration(topic, nextWordCount, nextIteration);
    }
  };

  const handleSetNewTopic = (newTopic: string) => {
    const nextIteration = iteration + 1;
    const nextWordCount = getWordCountForState(level, nextIteration);
    handleGeneration(newTopic, nextWordCount, nextIteration);
  };
  
  const handleContinue = () => {
    const nextIteration = iteration + 1;
    const nextWordCount = getWordCountForState(level, nextIteration);
    handleGeneration(topic, nextWordCount, nextIteration);
  };

  const handleTopicChange = (newTopic: string) => {
    const newKey = generateHistoryKey(newTopic, learningLanguage, level);
    const currentKey = generateHistoryKey(topic, learningLanguage, level);
  
    if (newKey !== currentKey) {
      const existingTopicState = history[newKey];
      if (existingTopicState) {
        // Topic exists in history, load its state
        handleSelectTopicFromHistory(newKey);
      } else {
        // New topic, generate a new dialogue
        if (iteration === 0) {
          // If we haven't started, just update the topic.
          setTopic(newTopic);
        } else {
          // Keep current progress but start the new topic
          const currentWordCount = getWordCountForState(level, iteration);
          handleGeneration(newTopic, currentWordCount, iteration);
        }
      }
    }
    setIsTopicChangeModalOpen(false);
  };
  
  const handleLearningLanguageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newLang = SUPPORTED_LANGUAGES.find(l => l.code === e.target.value) || SUPPORTED_LANGUAGES[0];
    setLearningLanguage(newLang);
    resetState();
    // Reset audio feature check for the new language
    setIsAudioFeatureAvailable(true);
    setShowAudioErrorBanner(false);
  };

  const handleTranslationLanguageChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newLangCode = e.target.value;
    const newLang = SUPPORTED_LANGUAGES.find(l => l.code === newLangCode) || SUPPORTED_LANGUAGES[0];
    setTranslationLanguage(newLang);

    if (iteration > 0 && dialogue.original) {
      setIsTranslationLoading(true);
      setError(null);
      const result = await translateText(dialogue.original, learningLanguage, newLang);
      if ('error' in result) {
        if (result.error === API_KEY_ERROR_CODE) {
          handleApiKeyError();
          setIsTranslationLoading(false);
          return;
        }
        setError(result.error);
      } else {
        setDialogue(prev => ({ ...prev, translation: result.translation }));
      }
      setIsTranslationLoading(false);
    }
  };
  
  const handleLevelChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newLevel = SUPPORTED_LEVELS.find(l => l.name === e.target.value) as Level || SUPPORTED_LEVELS[0];
    setLevel(newLevel);
    resetState(newLevel);
  };

  const handleSelectKey = async () => {
    if (typeof window.aistudio?.openSelectKey === 'function') {
      await window.aistudio.openSelectKey();
    }
    setIsKeyNeeded(false);
    resetState();
  };

  // History Handlers
  const handleSelectTopicFromHistory = (selectedTopicKey: string) => {
    const topicState = history[selectedTopicKey];
    if (topicState) {
      // Handle legacy items that don't have full context
      if (!topicState.learningLanguage || !topicState.level || !topicState.translationLanguage) {
        setError("This is a legacy history item and cannot be fully restored. Please start a new session for this topic.");
        setAppState(AppState.Error);
        setIsHistoryPanelOpen(false);
        return;
      }

      setTopic(topicState.topic);
      setIteration(topicState.iteration);
      setWordCount(topicState.wordCount);
      setDialogue(topicState.dialogue);
      setAudioData(topicState.audioData);
      setIsTranslationVisible(topicState.isTranslationVisible);
      setHasAudioBeenPlayed(topicState.audioData ? topicState.hasAudioBeenPlayed : true);
      setLevel(topicState.level);
      setLearningLanguage(topicState.learningLanguage);
      setTranslationLanguage(topicState.translationLanguage);
      setAppState(AppState.Ready);
      setError(null);
      setIsHistoryPanelOpen(false);
    }
  };

  const handleDeleteTopicFromHistory = (topicToDeleteKey: string) => {
    setHistory(prevHistory => {
      const newHistory = { ...prevHistory };
      delete newHistory[topicToDeleteKey];
      return newHistory;
    });

    const currentKey = generateHistoryKey(topic, learningLanguage, level);
    if (currentKey === topicToDeleteKey) {
      resetState();
    }
  };

  const handleClearHistory = () => {
    if (window.confirm("Are you sure you want to clear all your learning history? This cannot be undone.")) {
      setHistory({});
      resetState();
      setIsHistoryPanelOpen(false);
    }
  };

  const handleAnalyzeGrammar = (sentence: string) => {
    setSelectedSentence(sentence);
    setIsGrammarModalOpen(true);
  };

  const currentHistoryKey = iteration > 0 ? generateHistoryKey(topic, learningLanguage, level) : '';

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-purple-900 via-gray-900 to-indigo-900 opacity-60"></div>
      <div className="w-full max-w-2xl z-10">
        <header className="text-center mb-8">
          <h1 className="text-4xl md:text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-purple-400 to-indigo-400">
            Polyglot Progress
          </h1>
          <p className="text-gray-300 mt-2">Grow your vocabulary, one dialogue at a time.</p>
        </header>

        <main className="bg-white/5 border border-white/10 rounded-2xl shadow-2xl backdrop-blur-lg p-6 md:p-8 space-y-6">
          {showAudioErrorBanner && (
             <div className="bg-yellow-900/50 border border-yellow-700 text-yellow-200 px-4 py-3 rounded-lg relative text-sm" role="alert">
                <strong className="font-bold">Audio Feature Unavailable: </strong>
                <span className="block sm:inline">The text-to-speech service may not be available in your region. You can continue learning with text.</span>
                <button onClick={() => setShowAudioErrorBanner(false)} className="absolute top-0 bottom-0 right-0 px-4 py-3" aria-label="Close">
                  <XIcon className="w-5 h-5" />
                </button>
              </div>
          )}

          <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
             <div className="flex items-center space-x-2 text-sm text-gray-300 flex-wrap gap-y-2">
                <span className="font-semibold bg-white/10 px-3 py-1 rounded-full">Iteration: {iteration}</span>
                <span className="font-semibold bg-white/10 px-3 py-1 rounded-full">Word Count: {wordCount}</span>
                <button
                    onClick={() => setIsTopicChangeModalOpen(true)}
                    className="font-semibold bg-white/10 px-3 py-1 rounded-full hover:bg-white/20 transition-colors"
                    title="Change topic"
                >
                    Topic: {topic}
                </button>
             </div>
             <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 w-full sm:w-auto items-center">
                <div className="relative w-full sm:col-span-1">
                    <SignalIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <select
                        value={level.name}
                        onChange={handleLevelChange}
                        disabled={appState === AppState.Loading}
                        className="w-full pl-10 pr-4 py-2 bg-white/10 border border-white/20 rounded-lg appearance-none focus:ring-2 focus:ring-purple-400 focus:outline-none"
                        aria-label="Select proficiency level"
                    >
                        {SUPPORTED_LEVELS.map(l => (
                            <option key={l.name} value={l.name} className="bg-gray-800">{l.name}</option>
                        ))}
                    </select>
                </div>
                <div className="relative w-full sm:col-span-1">
                    <LanguageIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <select 
                      value={learningLanguage.code}
                      onChange={handleLearningLanguageChange}
                      disabled={appState === AppState.Loading}
                      className="w-full pl-10 pr-4 py-2 bg-white/10 border border-white/20 rounded-lg appearance-none focus:ring-2 focus:ring-purple-400 focus:outline-none"
                      aria-label="Select language to learn"
                    >
                      {SUPPORTED_LANGUAGES.map(lang => (
                        <option key={lang.code} value={lang.code} className="bg-gray-800">{lang.name}</option>
                      ))}
                    </select>
                </div>
                 <div className="relative w-full sm:col-span-1">
                    <LanguageIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <select 
                      value={translationLanguage.code}
                      onChange={handleTranslationLanguageChange}
                      disabled={appState === AppState.Loading}
                      className="w-full pl-10 pr-4 py-2 bg-white/10 border border-white/20 rounded-lg appearance-none focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                       aria-label="Select translation language"
                    >
                      {SUPPORTED_LANGUAGES.map(lang => (
                        <option key={lang.code} value={lang.code} className="bg-gray-800">{lang.name}</option>
                      ))}
                    </select>
                </div>
                <button 
                  onClick={() => setIsHistoryPanelOpen(true)}
                  className="p-2.5 bg-white/10 border border-white/20 rounded-lg hover:bg-white/20 transition-colors"
                  aria-label="Open learning history"
                >
                  <HistoryIcon className="w-5 h-5 text-gray-300" />
                </button>
            </div>
          </div>
          
            {isKeyNeeded ? (
                <div className="bg-black/20 rounded-lg p-6 min-h-[250px] flex flex-col items-center justify-center text-center">
                    <h2 className="text-2xl font-bold mb-4 text-purple-300">API Key Required</h2>
                    <p className="mb-6 text-gray-300 max-w-md">
                        To use this application, please select a Gemini API key. Ensure billing is enabled for your project.
                        <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="text-purple-400 hover:underline ml-1">
                            Learn more.
                        </a>
                    </p>
                    <button
                        onClick={handleSelectKey}
                        className="w-full max-w-xs flex items-center justify-center gap-3 bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 px-4 rounded-lg transition-all duration-200 text-lg shadow-lg hover:shadow-purple-500/50"
                    >
                        Select API Key
                    </button>
                </div>
            ) : (
                <>
                    <div className="bg-black/20 rounded-lg p-6 min-h-[250px] flex items-center justify-center">
                        {appState === AppState.Loading ? (
                        <GeneratingDialogueAnimation />
                        ) : error ? (
                        <div className="text-lg leading-relaxed whitespace-pre-wrap font-mono text-red-400">{error}</div>
                        ) : (
                        <div className="w-full text-left space-y-4">
                            <div>
                            <div className="flex items-center justify-between mb-2">
                                <h4 className="text-sm font-semibold text-purple-300 tracking-wider uppercase">{learningLanguage.name}</h4>
                                {isAudioFeatureAvailable && (
                                <div className="flex gap-3 items-center">
                                    {audioData && (
                                    <button 
                                        onClick={handleDownloadAudio}
                                        className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-all text-gray-300 hover:text-white"
                                        title="Download audio"
                                        aria-label="Download dialogue audio"
                                    >
                                        <DownloadIcon className="w-5 h-5" />
                                    </button>
                                    )}
                                    <button 
                                        onClick={handlePlayAudio}
                                        disabled={isAudioLoading || !audioData}
                                        className={`rounded-full transition-all duration-200 shadow-lg flex items-center justify-center p-3 ${
                                            isAudioLoading || !audioData
                                            ? "bg-white/10 text-gray-400 cursor-wait opacity-50"
                                            : "bg-purple-600 hover:bg-purple-500 text-white shadow-purple-500/30 hover:scale-105 active:scale-95"
                                        }`}
                                        aria-label="Play dialogue audio"
                                        title="Play audio"
                                    >
                                        {isAudioLoading ? <LoadingSpinner className="w-6 h-6" /> : <SpeakerWaveIcon className="w-6 h-6" />}
                                    </button>
                                </div>
                                )}
                            </div>
                            {!hasAudioBeenPlayed && iteration > 0 && isAudioFeatureAvailable ? (
                                <div className="text-center py-8 text-gray-400">
                                <p className="font-semibold text-lg">Press play to start listening.</p>
                                <p className="text-sm">The text will appear after the audio finishes. This is designed to train your listening skills. Listening is more important than reading, and this way is more effective.</p>
                                </div>
                            ) : (
                                <div className="space-y-4 font-mono">
                                    {iteration === 0 ? (
                                        <p className="text-lg leading-relaxed whitespace-pre-wrap">{dialogue.original}</p>
                                    ) : (
                                        dialogue.original.split('\n').map((line, idx) => {
                                            if (!line.trim()) return null;
                                            const transLine = dialogue.transliteration ? dialogue.transliteration.split('\n')[idx] : null;
                                            return (
                                                <div key={idx} className="group relative rounded-lg p-2 -mx-2 hover:bg-white/5 transition-colors">
                                                    <div className="flex justify-between items-start gap-4">
                                                        <div className="flex-grow">
                                                            <p className="text-lg leading-relaxed">{line}</p>
                                                            {transLine && (
                                                                <p className="text-base text-gray-400 italic mt-1">{transLine}</p>
                                                            )}
                                                        </div>
                                                        <button
                                                            onClick={() => handleAnalyzeGrammar(line)}
                                                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-2 bg-purple-500/10 rounded-lg text-purple-300 hover:text-purple-200 hover:bg-purple-500/20 transition-all"
                                                            title="Analyze Grammar"
                                                        >
                                                            <BookOpenIcon className="w-5 h-5" />
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            )}
                            </div>

                            {hasAudioBeenPlayed && (
                            <div className="border-t border-white/20 pt-4">
                                <div className="flex items-center justify-between mb-2">
                                <h4 className="text-sm font-semibold text-indigo-300 tracking-wider uppercase">{translationLanguage.name} Translation</h4>
                                <button
                                    onClick={() => setIsTranslationVisible(!isTranslationVisible)}
                                    className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-all"
                                    aria-label={isTranslationVisible ? "Hide translation" : "Show translation"}
                                    disabled={iteration === 0}
                                >
                                    {isTranslationVisible ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                                </button>
                                </div>
                                {isTranslationVisible && (
                                <div className="transition-all duration-300 ease-in-out">
                                    {isTranslationLoading ? (
                                    <div className="flex justify-center items-center py-4">
                                        <LoadingSpinner className="w-6 h-6 text-indigo-400" />
                                    </div>
                                    ) : (
                                    <p className="text-lg leading-relaxed whitespace-pre-wrap font-mono text-gray-300">{dialogue.translation}</p>
                                    )}
                                </div>
                                )}
                            </div>
                            )}
                        </div>
                        )}
                    </div>
                    
                    <button
                        onClick={handleNext}
                        disabled={appState === AppState.Loading || appState === AppState.TopicPrompt || isKeyNeeded}
                        className="w-full flex items-center justify-center gap-3 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition-all duration-200 text-lg shadow-lg hover:shadow-purple-500/50"
                    >
                        {appState !== AppState.Loading && <NextArrowIcon />}
                        {iteration === 0 ? "Start Learning" : "Next Dialogue"}
                    </button>
                </>
            )}
        </main>
      </div>

      <TopicModal 
        isOpen={appState === AppState.TopicPrompt}
        onSetTopic={handleSetNewTopic}
        onContinue={handleContinue}
        iteration={iteration}
        learningLanguage={learningLanguage}
        currentTopic={topic}
        onApiKeyNeeded={handleApiKeyError}
      />

      <TopicChangeModal
        isOpen={isTopicChangeModalOpen}
        currentTopic={topic}
        onSetTopic={handleTopicChange}
        onClose={() => setIsTopicChangeModalOpen(false)}
      />

      <HistoryPanel
        isOpen={isHistoryPanelOpen}
        history={history}
        currentHistoryKey={currentHistoryKey}
        onSelect={handleSelectTopicFromHistory}
        onDelete={handleDeleteTopicFromHistory}
        onClear={handleClearHistory}
        onClose={() => setIsHistoryPanelOpen(false)}
      />

      <GrammarAnalysisModal
        isOpen={isGrammarModalOpen}
        onClose={() => setIsGrammarModalOpen(false)}
        sentence={selectedSentence}
        language={learningLanguage}
        level={level}
        onApiKeyNeeded={handleApiKeyError}
      />
    </div>
  );
}