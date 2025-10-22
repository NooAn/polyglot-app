import React, { useState } from 'react';
import { XIcon } from './icons';

interface TopicChangeModalProps {
  isOpen: boolean;
  currentTopic: string;
  onSetTopic: (newTopic: string) => void;
  onClose: () => void;
}

const STATIC_TOPICS = ['Residence', 'Shopping', 'Hobbies'];

export const TopicChangeModal: React.FC<TopicChangeModalProps> = ({ isOpen, currentTopic, onSetTopic, onClose }) => {
  const [customTopic, setCustomTopic] = useState('');

  if (!isOpen) {
    return null;
  }

  const handleSetCustomTopic = () => {
    if (customTopic.trim()) {
      onSetTopic(customTopic.trim());
      setCustomTopic('');
    }
  };

  const handleSetStaticTopic = (topic: string) => {
    onSetTopic(topic);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white/10 border border-white/20 text-white rounded-2xl shadow-2xl p-8 max-w-md w-full transform transition-all duration-300 scale-100" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-6">
             <h2 className="text-2xl font-bold">Change Topic</h2>
             <button onClick={onClose} className="text-gray-400 hover:text-white p-1 rounded-full">
                <XIcon className="w-6 h-6" />
             </button>
        </div>
        <p className="text-gray-300 mb-4">Current topic: <span className="font-semibold">{currentTopic}</span></p>

        <div className="space-y-4">
            <p className="text-sm font-medium text-gray-300">Choose a preset topic:</p>
            <div className="flex flex-wrap gap-2">
                {STATIC_TOPICS.map((topic) => (
                    <button key={topic} onClick={() => handleSetStaticTopic(topic)} className="bg-white/20 hover:bg-white/30 text-white font-semibold py-2 px-4 rounded-lg transition-colors duration-200">
                        {topic}
                    </button>
                ))}
            </div>

             <div className="relative flex items-center pt-4">
                <div className="flex-grow border-t border-white/20"></div>
                <span className="flex-shrink mx-4 text-gray-400 text-sm">OR</span>
                <div className="flex-grow border-t border-white/20"></div>
            </div>

            <div>
              <label htmlFor="custom-topic" className="block text-sm font-medium text-gray-300 mb-2">Enter your own topic</label>
              <div className="flex gap-2">
                  <input
                    id="custom-topic"
                    type="text"
                    value={customTopic}
                    onChange={(e) => setCustomTopic(e.target.value)}
                    placeholder="e.g., At the Airport"
                    className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white placeholder-gray-400 focus:ring-2 focus:ring-purple-400 focus:outline-none"
                    onKeyDown={(e) => e.key === 'Enter' && handleSetCustomTopic()}
                  />
                  <button
                    onClick={handleSetCustomTopic}
                    disabled={!customTopic.trim()}
                    className="bg-purple-600 hover:bg-purple-700 disabled:bg-gray-500 disabled:cursor-not-allowed text-white font-bold py-2 px-4 rounded-lg transition-colors duration-200"
                  >
                    Set
                  </button>
              </div>
            </div>
        </div>
      </div>
    </div>
  );
};