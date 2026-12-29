import { useEffect, useState } from 'react';
import { Righteous } from 'next/font/google';
import styles from './FollowMessage.module.scss';

const righteous = Righteous({
  weight: '400',
  subsets: ['latin'],
});

// All letters start flickering within this many seconds, however long the name is.
const LETTER_SPREAD = 1;
const THANKS_WORDS = ['thanks', 'for', 'following!'];
// The thanks words start once the last letter has finished its 0.5s flicker.
const WORDS_START = LETTER_SPREAD + 0.5;
const WORD_SPREAD = 0.6;
const FOLLOW_SOUND = `${process.env.NEXT_PUBLIC_BUCKET_URL}/audio/follow.mp3`;
const FOLLOW_VOLUME = 0.7;

// Evenly spaced start times, shuffled so the letters or words light up in random order.
const getShuffledDelays = (count, spread) => {
  const delays = Array.from({ length: count }, (_, index) => (index / count) * spread);

  for (let i = delays.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [delays[i], delays[j]] = [delays[j], delays[i]];
  }

  return delays;
};

// Plays once when mounted, then calls onDone after the fade out.
export default function FollowMessage({ username, onDone }) {
  const letters = Array.from(username);
  const [letterDelays] = useState(() => getShuffledDelays(letters.length, LETTER_SPREAD));
  const [wordDelays] = useState(() => getShuffledDelays(THANKS_WORDS.length, WORD_SPREAD));

  useEffect(() => {
    const audio = new Audio(FOLLOW_SOUND);
    audio.volume = FOLLOW_VOLUME;
    audio.play().catch((error) => console.error('Unable to play follow sound', error));

    return () => audio.pause();
  }, []);

  // Flicker animations on the letters and words bubble up here too, so only the message's own fade counts.
  const handleAnimationEnd = (e) => {
    if (e.target === e.currentTarget) onDone();
  };

  return (
    <div className={`${styles.followMessage} ${righteous.className}`} onAnimationEnd={handleAnimationEnd}>
      <div>
        {letters.map((letter, index) => (
          <span key={index} className={styles.flicker} style={{ animationDelay: `${letterDelays[index]}s` }}>
            {letter}
          </span>
        ))}
      </div>
      <div className={styles.thanks}>
        {THANKS_WORDS.map((word, index) => (
          <span key={word} className={styles.flicker} style={{ animationDelay: `${WORDS_START + wordDelays[index]}s` }}>
            {word}{' '}
          </span>
        ))}
      </div>
    </div>
  );
}
