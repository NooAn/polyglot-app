import React from 'react';
import type { History } from '../types';
import { TrashIcon, XIcon } from './icons';

interface HistoryPanelProps {
  isOpen: boolean;
  history: History;
  currentHistoryKey: string;
  onSelect: (key: string) => void;
  onDelete: (key: string) => void;
  onClear: () => void;
  onClose: () => void;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({ isOpen, history, currentHistoryKey, onSelect, onDelete, onClear, onClose }) => {
  const historyKeys = Object.keys(history).sort((a, b) => a.localeCompare(b));

  return (
    <>
      <div 
        className={`fixed inset-0 bg-black z-40 transition-opacity duration-300 ${isOpen ? 'bg-opacity-70' : 'bg-opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />
      <div
        className={`fixed top-0 right-0 h-full w-full max-w-sm bg-gray-900/80 border-l border-white/20 shadow-2xl backdrop-blur-lg z-50 transform transition-transform duration-300 ease-in-out ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <div className="flex flex-col h-full">
          <header className="flex items-center justify-between p-4 border-b border-white/20 flex-shrink-0">
            <h2 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-purple-400 to-indigo-400">
              Learning History
            </h2>
            <button onClick={onClose} className="p-2 rounded-full text-gray-400 hover:text-white hover:bg-white/10">
              <XIcon className="w-6 h-6" />
            </button>
          </header>

          <div className="flex-grow p-4 overflow-y-auto">
            {historyKeys.length === 0 ? (
              <div className="flex items-center justify-center h-full text-gray-400">
                <p>Your history is empty.</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {historyKeys.map((topicKey) => {
                  const item = history[topicKey];
                  const isActive = topicKey === currentHistoryKey;
                  const isLegacy = !item.learningLanguage || !item.level;

                  return (
                    <li
                      key={topicKey}
                      className={`
                        group rounded-lg border transition-all duration-200
                        ${isActive ? 'bg-purple-600/30 border-purple-500' : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20'}
                      `}
                    >
                      <div className="flex items-center justify-between p-3">
                        <button onClick={() => onSelect(topicKey)} className="flex-grow text-left space-y-1">
                          {isLegacy ? (
                            <>
                              <p className={`font-semibold truncate ${isActive ? 'text-white' : 'text-gray-200'}`}>{item.topic}</p>
                              <p className="text-xs text-yellow-400">Legacy Entry</p>
                            </>
                          ) : (
                            <>
                              <p className={`font-semibold truncate ${isActive ? 'text-white' : 'text-gray-200'}`}>
                                {item.learningLanguage.name} ({item.level.name})
                              </p>
                              <p className="text-sm text-gray-400">
                                Topic: <span className="font-medium text-gray-300">{item.topic}</span>
                              </p>
                              <p className="text-xs text-gray-400">
                                To: {item.translationLanguage.name} | Iteration: {item.iteration} | Words: {item.wordCount}
                              </p>
                            </>
                          )}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(topicKey);
                          }}
                          className="ml-4 p-2 rounded-full text-gray-400 hover:text-red-400 hover:bg-red-500/10 opacity-50 group-hover:opacity-100 transition-opacity"
                          aria-label={`Delete entry`}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          
          {historyKeys.length > 0 && (
             <footer className="p-4 border-t border-white/20 flex-shrink-0">
                <button
                  onClick={onClear}
                  className="w-full bg-red-600/80 hover:bg-red-600 text-white font-bold py-2 px-4 rounded-lg transition-colors duration-200"
                >
                  Clear All History
                </button>
              </footer>
          )}
        </div>
      </div>
    </>
  );
};
