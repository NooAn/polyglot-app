import React, { useState, useEffect, useCallback } from 'react';
import { generateTopicSuggestions, API_KEY_ERROR_CODE } from '../services/geminiService';
import { LoadingSpinner, RefreshIcon } from './icons';
import type { Language } from '../types';

interface TopicModalProps {
  isOpen: boolean;
  onSetTopic: (newTopic: string) => void;
  onContinue: () => void;
  iteration: number;
  learningLanguage: Language;
  currentTopic: string;
  onApiKeyNeeded: () => void;
}

export const TopicModal: React.FC<TopicModalProps> = ({ isOpen, onSetTopic, onContinue, iteration, learningLanguage, currentTopic, onApiKeyNeeded }) => {
  const [newTopic, setNewTopic] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);

  const fetchSuggestions = useCallback(async () => {
    setIsLoadingSuggestions(true);
    setSuggestionError(null);
    const result = await generateTopicSuggestions(learningLanguage, currentTopic);
    if (Array.isArray(result)) {
      setSuggestions(result);
    } else {
      if (result.error === API_KEY_ERROR_CODE) {
        onApiKeyNeeded();
        return;
      }
      setSuggestionError(result.error);
      setSuggestions([]);
    }
    setIsLoadingSuggestions(false);
  }, [learningLanguage, currentTopic, onApiKeyNeeded]);

  useEffect(() => {
    if (isOpen) {
      fetchSuggestions();
    }
  }, [isOpen, fetchSuggestions]);

  if (!isOpen) {
    return null;
  }

  const handleSetTopic = () => {
    if (newTopic.trim()) {
      onSetTopic(newTopic.trim());
      setNewTopic('');
    }
  };

  const handleSuggestionClick = (topic: string) => {
    onSetTopic(topic);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 backdrop-blur-sm">
      <div className="bg-white/10 border border-white/20 text-white rounded-2xl shadow-2xl p-8 max-w-md w-full transform transition-all duration-300 scale-100 space-y-6">
        <div>
            <h2 className="text-2xl font-bold mb-2">Milestone Reached!</h2>
            <p className="text-gray-300">You've completed {iteration} dialogues. Time for a new challenge or shall we continue?</p>
        </div>

        {/* Suggestions */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-300">Need ideas? Try one of these:</h3>
            <button 
              onClick={fetchSuggestions} 
              disabled={isLoadingSuggestions}
              className="p-1.5 rounded-full text-gray-400 hover:bg-white/20 hover:text-white disabled:opacity-50 disabled:cursor-wait"
              aria-label="Refresh suggestions"
            >
              <RefreshIcon className={`w-4 h-4 ${isLoadingSuggestions ? 'animate-spin' : ''}`} />
            </button>
          </div>
          {isLoadingSuggestions ? (
            <div className="flex justify-center items-center h-16">
              <LoadingSpinner className="w-6 h-6 text-purple-400" />
            </div>
          ) : suggestionError ? (
            <div className="text-center text-red-400 text-sm p-2 bg-red-900/50 rounded-md">
              <p>Could not load suggestions.</p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => handleSuggestionClick(suggestion)}
                  className="bg-white/20 hover:bg-white/30 text-white font-semibold py-2 px-3 rounded-lg transition-colors duration-200 text-sm"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative flex items-center">
            <div className="flex-grow border-t border-white/20"></div>
            <span className="flex-shrink mx-4 text-gray-400 text-sm">OR</span>
            <div className="flex-grow border-t border-white/20"></div>
        </div>
        
        {/* Custom Input */}
        <div>
            <label htmlFor="topic" className="block text-sm font-medium text-gray-300 mb-2">Enter your own topic</label>
            <div className="flex gap-2">
              <input
                id="topic"
                type="text"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="e.g., Travel, Food, Hobbies"
                className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white placeholder-gray-400 focus:ring-2 focus:ring-purple-400 focus:outline-none"
              />
              <button
                onClick={handleSetTopic}
                disabled={!newTopic.trim()}
                className="bg-purple-600 hover:bg-purple-700 disabled:bg-gray-500 disabled:cursor-not-allowed text-white font-bold py-2 px-4 rounded-lg transition-colors duration-200 shrink-0"
              >
                Start
              </button>
            </div>
        </div>
        
        {/* Continue Button */}
        <button
          onClick={onContinue}
          className="w-full bg-white/20 hover:bg-white/30 text-white font-bold py-3 px-4 rounded-lg transition-colors duration-200"
        >
          Continue Current Topic
        </button>
      </div>
    </div>
  );
};