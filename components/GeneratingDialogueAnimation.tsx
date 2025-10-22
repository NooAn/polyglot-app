import React, { useState, useEffect } from 'react';
import { BrainIcon } from './icons';

const TIPS = [
  "Crafting your next dialogue...",
  "Tip: Try saying the phrases out loud!",
  "Polishing the translation...",
  "Did you know? Reviewing past dialogues helps retention.",
  "Building the conversation...",
  "Tip: Focus on listening before reading.",
  "Just a moment...",
  "Fun fact: The brain is more receptive to learning in short, focused bursts!",
];

const FLOATING_CHARS = ['A', '你好', 'Hola', 'Привет', 'こんにちは', 'B', 'مرحبا', 'Ciao'];
const POSITIONS = [
    { top: '-1rem', left: '1.5rem' },
    { top: '0.5rem', left: '4rem' },
    { top: '2.5rem', left: '3.5rem' },
    { top: '4rem', left: '1rem' },
    { top: '2.5rem', left: '-1.5rem' },
    { top: '0.5rem', left: '-1rem' },
    { top: '1.5rem', left: '0rem' },
    { top: '3rem', left: '1.5rem' },
];

export const GeneratingDialogueAnimation: React.FC = () => {
  const [currentTip, setCurrentTip] = useState(TIPS[0]);

  useEffect(() => {
    let tipIndex = 0;
    const interval = setInterval(() => {
      tipIndex = (tipIndex + 1) % TIPS.length;
      setCurrentTip(TIPS[tipIndex]);
    }, 2500);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex flex-col items-center justify-center text-center gap-6">
      <div className="relative">
        <BrainIcon className="w-16 h-16 text-purple-400 animate-pulse" />
        {FLOATING_CHARS.map((char, index) => {
          const style: React.CSSProperties = {
            animationDelay: `${index * 400}ms`,
            top: POSITIONS[index].top,
            left: POSITIONS[index].left,
          };
          return (
            <span
              key={index}
              className="absolute text-lg font-bold text-indigo-300 opacity-0 animate-float-up"
              style={style}
            >
              {char}
            </span>
          );
        })}
      </div>
      <p className="text-lg text-gray-300 transition-opacity duration-500">{currentTip}</p>
    </div>
  );
};
