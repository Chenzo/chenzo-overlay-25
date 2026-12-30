'use client';
import { useEffect, useRef, useState } from 'react';
import styles from './RaiderToken.module.scss';

const TOKEN_SOUND = `${process.env.NEXT_PUBLIC_BUCKET_URL}/audio/tokensound.mp3`;
const TOKEN_DURATION = 2500; // 1.2s flight + 1s spin (bounces and slides meanwhile) + 0.3s fade, see RaiderToken.module.scss

// One of these is mounted per redemption, so several can be on screen at once.
export default function RaiderToken({ onDone }) {
  // Random side, distance and arc height for each token.
  const [landX] = useState(() => {
    const side = Math.random() < 0.5 ? -1 : 1;
    return side * (Math.random() * 30 + 10); // comes to rest 10vw to 40vw either side of center
  });
  const [peakHeight] = useState(() => Math.random() * 200 + 250); // 250px to 450px
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const audio = new Audio(TOKEN_SOUND);
    audio.play().catch((error) => {
      console.error('Unable to play token sound', error);
    });

    // Not cleared on unmount, so a token cut short by a theme change is still removed from the list
    // in Overlay and doesn't replay when the theme comes back.
    setTimeout(() => {
      onDoneRef.current();
    }, TOKEN_DURATION);
  }, []);

  return (
    <div className={styles.raiderTokenWrapper} style={{ '--land-x': `${landX}vw`, '--peak-height': `${peakHeight}px` }}>
      <div className={styles.arc}>
        <img src='/images/raider-token.webp' alt='Raider Token' className={styles.raiderToken} />
      </div>
    </div>
  );
}
