import React, { useState, useEffect } from 'react';
import { generateGrammarAnalysis, API_KEY_ERROR_CODE } from '../services/geminiService';
import { LoadingSpinner, XIcon, BookOpenIcon } from './icons';
import type { Language, Level, GrammarAnalysis } from '../types';

interface GrammarAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  sentence: string;
  language: Language;
  level: Level;
  onApiKeyNeeded: () => void;
}

export const GrammarAnalysisModal: React.FC<GrammarAnalysisModalProps> = ({
  isOpen, onClose, sentence, language, level, onApiKeyNeeded
}) => {
  const [analysis, setAnalysis] = useState<GrammarAnalysis | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchAnalysis = async () => {
      if (isOpen && sentence) {
        setIsLoading(true);
        setError(null);
        setAnalysis(null);
        
        const result = await generateGrammarAnalysis(sentence, language, level);
        
        if ('error' in result) {
             if (result.error === API_KEY_ERROR_CODE) {
                onApiKeyNeeded();
             } else {
                setError(result.error);
             }
        } else {
            setAnalysis(result);
        }
        setIsLoading(false);
      }
    };

    fetchAnalysis();
  }, [isOpen, sentence, language, level, onApiKeyNeeded]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 backdrop-blur-sm p-4" onClick={onClose}>
      <div 
        className="bg-gray-900 border border-white/20 text-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col" 
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center p-6 border-b border-white/10">
          <div className="flex items-center gap-3">
             <div className="p-2 bg-purple-500/20 rounded-lg text-purple-300">
                <BookOpenIcon className="w-6 h-6" />
             </div>
             <h2 className="text-xl font-bold">Grammar Analysis</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors">
            <XIcon className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-grow">
           <div className="mb-6 bg-white/5 p-4 rounded-lg border-l-4 border-purple-500">
              <p className="text-lg font-medium text-gray-200 font-mono" dir="auto">{sentence}</p>
           </div>

           {isLoading ? (
             <div className="flex flex-col items-center justify-center py-12 space-y-4">
               <LoadingSpinner className="w-10 h-10 text-purple-400" />
               <p className="text-gray-400 animate-pulse">Analyzing sentence structure...</p>
             </div>
           ) : error ? (
             <div className="bg-red-500/10 border border-red-500/50 text-red-200 p-4 rounded-lg">
               {error}
             </div>
           ) : analysis ? (
             <div className="space-y-8">
                <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Breakdown</h3>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {analysis.tokens.map((token, idx) => (
                            <div key={idx} className="bg-white/5 border border-white/10 rounded-lg p-3 hover:bg-white/10 transition-colors">
                                <div className="mb-2">
                                    <p className="font-bold text-indigo-300 text-lg" dir="auto">{token.term}</p>
                                    {token.transliteration && (
                                        <p className="text-sm text-gray-400 font-mono italic">{token.transliteration}</p>
                                    )}
                                </div>
                                <p className="text-xs text-purple-200 bg-purple-500/20 px-2 py-0.5 rounded-full inline-block mb-2">{token.type}</p>
                                <p className="text-sm text-gray-300 mb-1"><span className="text-gray-500">Meaning:</span> {token.definition}</p>
                                {token.notes && <p className="text-xs text-gray-400 italic mt-2 border-t border-white/10 pt-2">{token.notes}</p>}
                            </div>
                        ))}
                    </div>
                </div>

                {analysis.overview && (
                    <div className="space-y-2">
                         <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Overview</h3>
                         <p className="text-gray-300 leading-relaxed bg-white/5 p-4 rounded-lg text-sm">{analysis.overview}</p>
                    </div>
                )}

                {analysis.alphabet && analysis.alphabet.length > 0 && (
                     <div className="space-y-4 pt-4 border-t border-white/10">
                        <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                            <span>Alphabet Helper</span>
                            <span className="text-xs normal-case bg-white/10 px-2 py-0.5 rounded text-gray-400 font-normal">Letters used in this sentence</span>
                        </h3>
                        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
                            {analysis.alphabet.map((item, idx) => (
                                <div key={idx} className="bg-white/5 border border-white/10 rounded p-2 text-center hover:bg-white/10 transition-colors">
                                    <div className="text-xl font-bold text-indigo-300 mb-1">{item.char}</div>
                                    <div className="text-xs font-mono text-gray-400">{item.transliteration}</div>
                                    {item.name && <div className="text-[10px] text-gray-500 mt-1 truncate">{item.name}</div>}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
             </div>
           ) : null}
        </div>
      </div>
    </div>
  );
};