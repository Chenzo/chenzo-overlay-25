/* eslint-disable jsx-a11y/alt-text */
import { useState, useEffect, useRef } from 'react';
import { Roboto_Condensed } from 'next/font/google';
import styles from './DiscordImage.module.scss';

const robotoCondensed = Roboto_Condensed({ subsets: ['latin'], weight: ['400', '700'] });

export default function DiscordImage({ pushedImage, setPushedImage, setCurrentAudio, isSotTheme }) {
  const [postid, setPostid] = useState(null);
  const [isTenor, setIsTenor] = useState(false);
  const parentAside = useRef(null);

  const [caption, setCaption] = useState(null);

  useEffect(() => {
    if (!pushedImage) {
      return;
    }

    /* console.log("!!!pushed image: ");
        console.log(pushedImage); */
    const script = document.createElement('script');

    if (pushedImage?.url?.includes('tenor')) {
      //get the last part of url after the last -
      setPostid(pushedImage.url.split('-').pop());
      setIsTenor(true);

      script.src = 'https://tenor.com/embed.js';
      script.async = true;
      document.body.appendChild(script);
    } else {
      setIsTenor(false);
    }

    const captionMarkUp = (
      <>
        <span>{pushedImage.pusher}</span> pushed this image posted by <span>{pushedImage.author}</span> in{' '}
        <span>{pushedImage.channel}</span>
      </>
    );
    setCaption(captionMarkUp);

    console.log('setting audio to shutter');
    setCurrentAudio('shutter');
    // eslint-disable-next-line no-unused-vars
    const timer = setTimeout(() => {
      console.log('clearing pushed image');
      setPushedImage(null);
    }, 18000);
    /* if (isTenor) {
            return () => {
                if (isTenor) {
                    document.body.removeChild(script);
                }
            }
        } */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pushedImage]);

  const checkDimensions = (e) => {
    // Videos report their size via videoWidth/videoHeight; images via width/height.
    const width = e.target.videoWidth ?? e.target.width;
    const height = e.target.videoHeight ?? e.target.height;
    if (width > height) {
      console.log('wide image');
      parentAside.current.classList.add(styles.wide);
    }
  };

  const isVideo = pushedImage?.mediaType === 'video';

  return (
    <div className={styles.DiscordImage}>
      {pushedImage && (
        <aside
          ref={parentAside}
          className={`${styles.imageAside} ${isTenor ? styles.tenor : null} ${
            isSotTheme ? '' : `${styles.card} ${robotoCondensed.className}`
          }`}
        >
          {/* <img src="https://cdn.dribbble.com/users/185738/screenshots/2751203/cowboy.gif" className={styles.theImage} /> */}
          {!isTenor && !isVideo && <img src={pushedImage.url} className={styles.pushedImage} onLoad={checkDimensions} />}
          {!isTenor && isVideo && (
            <video
              src={pushedImage.url}
              className={styles.pushedImage}
              onLoadedMetadata={checkDimensions}
              autoPlay
              muted
              loop
              playsInline
            />
          )}
          {isTenor && (
            <div className='tenor-gif-embed' data-postid={postid} data-share-method='host' data-width='120%'>
              <a href={pushedImage.url}>Loading Image From tenor</a>
            </div>
          )}
          {isSotTheme && (
            <div className={styles.titleCard}>
              <p className={`${styles.caption} windlass`}>{caption}</p>
              <img src='/images/tbanner.png' className={styles.imageBanner} />
            </div>
          )}
          {!isSotTheme && (
            <div className={styles.cardCaption}>
              <p className={styles.cardTitle}>
                <span>{pushedImage.pusher}</span> pushed an image
              </p>
              <p className={styles.cardMeta}>
                Posted by {pushedImage.author} in {pushedImage.channel}
              </p>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
