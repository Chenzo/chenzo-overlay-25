import { useEffect, useLayoutEffect, useRef } from 'react';
import { Righteous } from 'next/font/google';
import styles from './SubMessage.module.scss';

const righteous = Righteous({
  weight: '400',
  subsets: ['latin'],
});

// All letters launch within this many seconds, however long the name is.
const LETTER_SPREAD = 0.8;
// The message words launch once the last letter has landed (each flight takes 0.6s).
const WORDS_START = LETTER_SPREAD + 0.6;
const WORD_SPREAD = 0.6;
const SUB_SOUND = `${process.env.NEXT_PUBLIC_BUCKET_URL}/audio/subscribe.mp3`;
const SUB_VOLUME = 0.5;

// Plays once when mounted, then calls onDone after the fade out.
export default function SubMessage({ username, message, onDone }) {
  const messageRef = useRef(null);
  const letters = Array.from(username);
  const words = message.split(' ');

  // Tell each letter and word how far it sits from the center of the message, so it can start there.
  useLayoutEffect(() => {
    const container = messageRef.current;

    container.querySelectorAll(`.${styles.fly}`).forEach((piece) => {
      const x = container.offsetWidth / 2 - (piece.offsetLeft + piece.offsetWidth / 2);
      const y = container.offsetHeight / 2 - (piece.offsetTop + piece.offsetHeight / 2);
      piece.style.setProperty('--from-x', `${x}px`);
      piece.style.setProperty('--from-y', `${y}px`);
    });
  }, [username, message]);

  useEffect(() => {
    const audio = new Audio(SUB_SOUND);
    audio.volume = SUB_VOLUME;
    audio.play().catch((error) => console.error('Unable to play sub sound', error));

    return () => audio.pause();
  }, []);

  // The fly-in animations bubble up here too, so only the message's own fade counts.
  const handleAnimationEnd = (e) => {
    if (e.target === e.currentTarget) onDone();
  };

  return (
    <div ref={messageRef} className={`${styles.subMessage} ${righteous.className}`} onAnimationEnd={handleAnimationEnd}>
      <div>
        {letters.map((letter, index) => (
          <span
            key={index}
            className={styles.fly}
            style={{ animationDelay: `${(index / letters.length) * LETTER_SPREAD}s` }}
          >
            {letter}
          </span>
        ))}
      </div>
      <div className={styles.message}>
        {words.map((word, index) => (
          <span
            key={index}
            className={styles.fly}
            style={{ animationDelay: `${WORDS_START + (index / words.length) * WORD_SPREAD}s` }}
          >
            {word}
          </span>
        ))}
      </div>
    </div>
  );
}
