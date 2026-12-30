/* eslint-disable react-hooks/exhaustive-deps */
'use client';

import { useEffect, useRef, useState } from 'react';
import { hasFullAccess } from '../config/authorizedUsers';

import styles from './Overlay.module.scss';
import AudioObject from './AudioObject';
import VideoObject, { videoClips } from './VideoObject';
import ChatRelay from './ChatRelay';
import LoginButton from './LoginButton';
import LogOutButton from './LogOutButton';
import RewardCreator from './RewardCreator';
import EventSubHandler from './EventSubHandler';
import { themes } from './themes';
import { rewardsByTheme } from '../config/rewards';
import CameraHolder from './CameraHolder';
import AudioWaveform from './AudioWaveform';
import DiscordImage from './DiscordImage';
import FollowMessage from './FollowMessage';
import SubMessage from './SubMessage';
//import Listener from './Listener';

// Twitch category name for each theme, as listed on Twitch (matched case-insensitively).
const twitchCategories = {
  SoT: 'Sea of Thieves',
  Arc: 'ARC Raiders',
};

export default function Overlay({}) {
  const murrayURL = process.env.NEXT_PUBLIC_MURRAY_SERVER;
  const [alignment, setAlignment] = useState(50);
  const [currentAudio, setCurrentAudio] = useState('');
  const [currentVideo, setCurrentVideo] = useState('');
  const [sunkShipArray, setSunkShipArray] = useState([]);
  const [pushedImage, setPushedImage] = useState(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [menuOpen, setMenuOpen] = useState(true);
  const [overlayToggle, setOverlayToggle] = useState(null); // Possible values: '', 'afk', 'whiskey', 'family', 'skullvatar'
  const [streamTitle, setStreamTitle] = useState('');
  const [discordMessages, setDiscordMessages] = useState({
    SoT: `The crew of the Holy Bartender has set sail again on The Sea of Thieves! There's a stream! Come watch along https://www.twitch.tv/chenzorama`,
    Arc: 'Pirates in Speranza',
  });
  const [isUpdatingTwitch, setIsUpdatingTwitch] = useState(false);
  const [twitchUpdateError, setTwitchUpdateError] = useState('');

  const isDevelopment = false; // = process.env.NODE_ENV === 'development';
  console.log('isDevelopment:', isDevelopment);

  const [isLive, setIsLive] = useState(false);
  const [showCoin, setShowCoin] = useState(false);
  const [alertQueue, setAlertQueue] = useState([]); // Follows and subs waiting to be thanked, shown one at a time
  const [tokens, setTokens] = useState([]); // Ids of the raider tokens on screen, one per redemption
  const nextTokenIdRef = useRef(0);
  // Dev-only placeholder backdrop so the transparent overlay has something behind it to check
  // positioning/contrast against. Rolled once per mount, not on every re-render.
  const [devGradient] = useState(() => {
    const randomGray = () => {
      const value = Math.round(Math.random() * (191 - 64) + 64); // 25%-75% gray
      return `rgb(${value}, ${value}, ${value})`;
    };
    return `linear-gradient(135deg, ${randomGray()}, ${randomGray()})`;
  });

  const [showBartender, setShowBartender] = useState(true);
  const [showCamera, setShowCamera] = useState(true);
  const [showWaveform, setShowWaveform] = useState(false);
  const [activeTheme, setActiveTheme] = useState(null); // Possible values: null, 'SoT', 'Arc' — set by Murray's setTheme event or the menu's stream buttons

  // The Discord message follows the active theme. It's kept in a ref because checkStreamStatus
  // polls from the first render and would otherwise post the message as it was on page load.
  const streamDescription = discordMessages[activeTheme] || discordMessages.SoT;
  const streamDescriptionRef = useRef(streamDescription);
  useEffect(() => {
    streamDescriptionRef.current = streamDescription;
  }, [streamDescription]);

  // Twitch followers/subs + chat: fetched here at the overlay level so the connection stays up
  // regardless of theme, then handed down as props to whichever theme is mounted to render.
  const [followers, setFollowers] = useState([]);
  const [subs, setSubs] = useState([]);
  const [showingSubs, setShowingSubs] = useState(false);
  const [isChatting, setIsChatting] = useState(false);
  const [chatMessage, setChatMessage] = useState(null);

  // Tells the Stream Deck plugin what the overlay is showing. Only the OBS browser source reports,
  // so an open browser tab can't contradict it. Add ?reportState=1 to the URL to test in a browser.
  const reportOverlayState = async () => {
    const isReporter =
      Boolean(window.obsstudio) || new URLSearchParams(window.location.search).get('reportState') === '1';
    if (!isReporter) {
      return;
    }

    try {
      const response = await fetch(`${murrayURL}/crewBoard/pushSound`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          theEvent: 'overlayState',
          theTarget: '',
          theValue: { overlayToggle: overlayToggleRef.current || '' },
          uid: 'teaxc64in',
        }),
      });
      if (!response.ok) {
        console.error('Error reporting overlay state:', response.status);
      }
    } catch (error) {
      console.error('Error reporting overlay state:', error);
    }
  };

  // The event handler in listenToServer is set up once, so it reads the current value from a ref.
  const overlayToggleRef = useRef(overlayToggle);
  useEffect(() => {
    overlayToggleRef.current = overlayToggle;
    reportOverlayState();
  }, [overlayToggle]);

  const listenToServer = () => {
    console.log('Listening to server...');
    console.log(`${murrayURL}/overlay-events`);
    const eventSource = new EventSource(`${murrayURL}/overlay-events`);

    // Runs on the first connection and every reconnect.
    eventSource.onopen = () => {
      reportOverlayState();
    };

    eventSource.onmessage = (event) => {
      console.log('event received');
      const data = JSON.parse(event.data);
      const uid = data?.uid;

      console.log(data);

      if (uid == 'teaxc64in') {
        if (data?.theEvent == 'setAlignment') {
          setAlignment(parseInt(data.theTarget));
        } else if (data?.theEvent == 'playaudio') {
          console.log(`play audio: ${data.theTarget}`);
          if (data.theTarget === 'stop') {
            setCurrentAudio('stop');
            setCurrentVideo('stop');
          } else if (videoClips.some((clip) => clip.id === data.theTarget)) {
            setCurrentVideo(data.theTarget);
          } else {
            setCurrentAudio(data.theTarget);
          }
        } else if (data?.theEvent == 'overlayToggle') {
          console.log(`data?.theEvent: ${data.theTarget}`);
          setOverlayToggle(data.theTarget); // Possible values: '', 'afk', 'whiskey', 'family', 'skullvatar'
        } else if (data?.theEvent == 'requestState') {
          reportOverlayState();
        } else if (data?.theEvent == 'showBartender') {
          setShowBartender(data?.theTarget === 'true' ? true : false);
        } else if (data?.theEvent == 'showCamera') {
          setShowCamera(data?.theTarget === 'true' ? true : false);
          localStorage.setItem('overlayShowCamera', data?.theTarget === 'true' ? 'true' : 'false');
        } else if (data?.theEvent == 'showWaveform') {
          setShowWaveform(data?.theTarget === 'true' ? true : false);
          localStorage.setItem('overlayShowWaveform', data?.theTarget === 'true' ? 'true' : 'false');
        } else if (data?.theEvent == 'setTheme') {
          console.log(`Setting active theme: ${data.theTarget}`);
          setActiveTheme(data.theTarget); // Possible values: 'SoT', 'Arc'
          localStorage.setItem('overlayTheme', data.theTarget);
        } else if (
          data?.theEvent == 'shipsunk' ||
          data?.theEvent == 'shipresunk' ||
          data?.theEvent == 'shipsunk-flag' ||
          data?.theEvent == 'shipresunk-flag' ||
          data?.theEvent == 'factionshipsunk' ||
          data?.theEvent == 'factionshipsunk-flag'
        ) {
          let daShip = data?.theTarget.split('-')[0];
          setSunkShipArray((sunkShipArray) => [...sunkShipArray, daShip]);
        } else if (
          (data?.theEvent == 'didEvent' && data?.theTarget == 'bbsunk') ||
          (data?.theEvent == 'didEvent' && data?.theTarget == 'bbpsunk')
        ) {
          console.log('burning blade');
          setSunkShipArray((sunkShipArray) => [...sunkShipArray, 'bblade']);
        } else if (data?.theEvent == 'imagePush') {
          console.log('imagePush!!!');
          console.log(data);
          setPushedImage(data.theValue);
        }
      }
    };

    eventSource.onerror = () => {
      console.error('Connection lost. Reconnecting...');
    };
  };

  const checkStreamStatus = async () => {
    console.log('Checking Twitch status...');

    try {
      //const response = await fetch('/api/checkTwitch?username=your-twitch-username');
      const response = await fetch('/api/checkTwitch');
      const data = await response.json();

      if (data.isLive) {
        //setStatus(`🎥 ${data.streamData.user_name} is LIVE!`);
        setIsLive(true);
        streamHasStarted(data.streamData);
      } else {
        //setStatus('🔴 Currently offline.');
        setIsLive(false);
        setTimeout(() => {
          checkStreamStatus();
        }, 60000);
      }
    } catch (error) {
      console.error('Error fetching Twitch status:', error);
      setTimeout(() => {
        checkStreamStatus();
      }, 60000);
    }
  };

  const fakePostToAnounce = () => {
    const streamData = {
      id: '52780894349',
      user_id: '58652316',
      user_login: 'chenzorama',
      user_name: 'Chenzorama',
      game_id: '490377',
      game_name: 'Sea of Thieves',
      type: 'live',
      title: 'TESTING: Testing new stream overlay and stream start detection.',
      viewer_count: 0,
      started_at: '2024-12-26T18:06:57Z',
      language: 'en',
      thumbnail_url: 'https://static-cdn.jtvnw.net/previews-ttv/live_user_chenzorama-{width}x{height}.jpg',
      tag_ids: [],
      tags: ['seaofthieves', 'jabroni', 'SoTOrb', 'English'],
      is_mature: false,
    };
    postToAnounce(streamData.title, streamData.game_name, streamData.thumbnail_url);
  };

  const postToAnounce = async (title, game_name, thumbnail_url) => {
    console.log('Posting to Discord...');

    const width = 1920;
    const height = 1080;

    //let streamDescription = `The crew of the Holy Bartender has set sail again in ${game_name}! There's a stream! Come watch along https://www.twitch.tv/chenzorama`;

    const cleaned_thumbnail_url = thumbnail_url.replace('{width}', width).replace('{height}', height);

    const randomNumber = Math.floor(Math.random() * 1000000);

    const data = {
      title: title,
      game_name: game_name,
      thumbnail_url: `${cleaned_thumbnail_url}?rn=${randomNumber}`,
      streamDescription: streamDescriptionRef.current,
    };

    const response = await fetch('/api/postToDiscord', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    const result = await response.json();

    if (response.ok) {
      console.log('Successfully posted:', result.data);
    } else {
      console.error('Error:', result.error);
    }
  };

  const streamHasStarted = (streamData) => {
    console.log('Stream has started:');
    console.log(streamData);
    /*
      {
      "id": "52780894349",
      "user_id": "58652316",
      "user_login": "chenzorama",
      "user_name": "Chenzorama",
      "game_id": "490377",
      "game_name": "Sea of Thieves",
      "type": "live",
      "title": "TESTING: Testing new stream overlay and stream start detection.",
      "viewer_count": 0,
      "started_at": "2024-12-26T18:06:57Z",
      "language": "en",
      "thumbnail_url": "https://static-cdn.jtvnw.net/previews-ttv/live_user_chenzorama-{width}x{height}.jpg",
      "tag_ids": [],
      "tags": [
          "seaofthieves",
          "jabroni",
          "SoTOrb",
          "English"
      ],
      "is_mature": false
  }*/
    postToAnounce(streamData.title, streamData.game_name, streamData.thumbnail_url);
  };

  const setDiscordMessage = (theme, message) => {
    const updatedMessages = { ...discordMessages, [theme]: message };
    setDiscordMessages(updatedMessages);
    localStorage.setItem('overlayDiscordMessages', JSON.stringify(updatedMessages));
  };

  const updateTwitchChannel = async (categoryName) => {
    const headers = {
      Authorization: `Bearer ${localStorage.getItem('twitchAccessToken')}`,
      'Client-Id': process.env.NEXT_PUBLIC_TWITCH_CLIENT_ID,
    };

    const searchResponse = await fetch(
      `https://api.twitch.tv/helix/search/categories?query=${encodeURIComponent(categoryName)}`,
      { headers }
    );
    const searchResult = await searchResponse.json();
    if (!searchResponse.ok) {
      throw new Error(searchResult.message);
    }

    const category = searchResult.data.find((item) => item.name.toLowerCase() === categoryName.toLowerCase());
    if (!category) {
      throw new Error(`Category "${categoryName}" not found`);
    }

    const updateResponse = await fetch(
      `https://api.twitch.tv/helix/channels?broadcaster_id=${process.env.NEXT_PUBLIC_TWITCH_USERID}`,
      {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: streamTitle, game_id: category.id }),
      }
    );
    if (!updateResponse.ok) {
      const updateResult = await updateResponse.json();
      throw new Error(updateResult.message);
    }
  };

  const handleStreamGame = async (theme) => {
    setActiveTheme(theme);
    localStorage.setItem('overlayTheme', theme);
    setTwitchUpdateError('');
    setIsUpdatingTwitch(true);

    try {
      await updateTwitchChannel(twitchCategories[theme]);
      closeMenu();
    } catch (error) {
      console.error('Error updating Twitch channel:', error);
      setTwitchUpdateError(`Twitch was not updated: ${error.message}`);
    } finally {
      setIsUpdatingTwitch(false);
    }
  };

  const openMenu = () => {
    console.log('Opening menu...');
    setMenuOpen(true);
  };

  const closeMenu = () => {
    console.log('Closing menu...');
    setMenuOpen(false);
  };

  const handleCoinRewardRedeemed = () => {
    console.log('Ancient coin reward redeemed!');
    setShowCoin(true);
  };

  const handleCoinHidden = () => {
    setShowCoin(false);
  };

  const handleFollow = (follow) => {
    setAlertQueue((queue) => [...queue, { ...follow, type: 'follow' }]);
  };

  const handleSub = (sub) => {
    setAlertQueue((queue) => [...queue, { ...sub, type: 'sub' }]);
  };

  const handleAlertDone = () => {
    setAlertQueue((queue) => queue.slice(1));
  };

  const handleTokenRewardRedeemed = () => {
    console.log('Raider token reward redeemed!');
    const id = nextTokenIdRef.current;
    nextTokenIdRef.current += 1;
    setTokens((currentTokens) => [...currentTokens, id]);
  };

  const handleTokenDone = (id) => {
    setTokens((currentTokens) => currentTokens.filter((tokenId) => tokenId !== id));
  };

  useEffect(() => {
    // Restore the last theme and camera/waveform toggles sent by Murray (saved in listenToServer).
    const savedTheme = localStorage.getItem('overlayTheme');
    if (savedTheme) setActiveTheme(savedTheme);
    const savedShowCamera = localStorage.getItem('overlayShowCamera');
    if (savedShowCamera) setShowCamera(savedShowCamera === 'true');
    const savedShowWaveform = localStorage.getItem('overlayShowWaveform');
    if (savedShowWaveform) setShowWaveform(savedShowWaveform === 'true');
    // Restore the Discord messages edited in the menu (saved in setDiscordMessage).
    const savedDiscordMessages = localStorage.getItem('overlayDiscordMessages');
    if (savedDiscordMessages) setDiscordMessages(JSON.parse(savedDiscordMessages));

    if (!isDevelopment) {
      listenToServer();
      checkStreamStatus();
    }

    const accessToken = localStorage.getItem('twitchAccessToken');
    console.log('accessToken from storage', accessToken);

    if (accessToken) {
      setLoggedIn(true);
    } else {
      setLoggedIn(false);
    }

    //const soundEvents = listenToSoundBoard();

    return () => {
      console.log('Cleaning up event listeners...');
      soundEvents.close();
    };
  }, []);

  // Check if logged in user has level 0 access
  const [hasLevel0Access, setHasLevel0Access] = useState(false);
  const [username, setUsername] = useState(null);

  // Fetch user data and check authorization when logged in
  useEffect(() => {
    if (loggedIn) {
      const accessToken = localStorage.getItem('twitchAccessToken');

      if (accessToken) {
        const fetchUserAndCheckAuth = async () => {
          try {
            const response = await fetch('https://api.twitch.tv/helix/users', {
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Client-Id': process.env.NEXT_PUBLIC_TWITCH_CLIENT_ID,
              },
            });

            if (response.ok) {
              const data = await response.json();

              if (data.data && data.data.length > 0) {
                const user = data.data[0];
                setUsername(user.login);
                const hasAccess = hasFullAccess(user.login);
                setHasLevel0Access(hasAccess);
                console.log('username', user.login, 'hasAccess', hasAccess);
              }
            }
          } catch (error) {
            console.error('Error fetching user data:', error);
            setHasLevel0Access(false);
          }
        };

        fetchUserAndCheckAuth();
      }
    } else {
      setHasLevel0Access(false);
      setUsername(null);
    }
  }, [loggedIn]);

  // Load the current stream title from Twitch each time the menu opens.
  useEffect(() => {
    if (!loggedIn || !menuOpen) return;

    const fetchStreamTitle = async () => {
      try {
        const response = await fetch(
          `https://api.twitch.tv/helix/channels?broadcaster_id=${process.env.NEXT_PUBLIC_TWITCH_USERID}`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem('twitchAccessToken')}`,
              'Client-Id': process.env.NEXT_PUBLIC_TWITCH_CLIENT_ID,
            },
          }
        );

        if (!response.ok) {
          throw new Error('Failed to fetch stream title');
        }

        const data = await response.json();
        setStreamTitle(data.data[0].title);
      } catch (error) {
        console.error(error);
        setTwitchUpdateError('Could not load the stream title from Twitch.');
      }
    };

    setTwitchUpdateError('');
    fetchStreamTitle();
  }, [loggedIn, menuOpen]);

  // Poll followers/subs regardless of theme; the active theme renders the resulting data.
  useEffect(() => {
    const accessToken = localStorage.getItem('twitchAccessToken');
    const broadcaster_id = process.env.NEXT_PUBLIC_TWITCH_USERID;

    const fetchSubscribers = async () => {
      try {
        const response = await fetch(
          `https://api.twitch.tv/helix/subscriptions?broadcaster_id=${broadcaster_id}&first=10`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Client-Id': process.env.NEXT_PUBLIC_TWITCH_CLIENT_ID,
            },
          }
        );

        if (!response.ok) {
          throw new Error('Failed to fetch subscribers');
        }

        const data = await response.json();

        setSubs(data.data || []);
        return data.data;
      } catch (error) {
        console.error(error);
      }
    };

    const fetchFollowers = async () => {
      try {
        const response = await fetch(
          `https://api.twitch.tv/helix/channels/followers?broadcaster_id=${broadcaster_id}&first=10`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Client-Id': process.env.NEXT_PUBLIC_TWITCH_CLIENT_ID,
            },
          }
        );

        if (!response.ok) {
          throw new Error('Failed to fetch followers');
        }

        const data = await response.json();
        setFollowers(data.data || []);
      } catch (error) {
        console.error(error);
      }
    };

    if (loggedIn && accessToken && !isDevelopment) {
      fetchFollowers();
      fetchSubscribers();
    }

    const interval = setInterval(() => {
      if (!isDevelopment) {
        setShowingSubs((prevShowingSubs) => !prevShowingSubs);
        fetchFollowers();
        fetchSubscribers();
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [loggedIn]);

  if (!loggedIn) {
    return (
      <section className={styles.overlay}>
        <LoginButton />
      </section>
    );
  }

  if (!hasLevel0Access) {
    return (
      <section className={styles.overlay}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            height: '100vh',
            color: '#333',
            gap: '20px',
          }}
        >
          <h1>Access Denied</h1>
          {username && <p style={{ fontSize: '14px', color: '#666' }}>Username: {username}</p>}
          <LogOutButton setLoggedIn={setLoggedIn} redirectTo={window.location.pathname} />
        </div>
      </section>
    );
  }

  const activeThemeConfig = activeTheme ? themes[activeTheme] : null;
  const currentThemeRewards = activeTheme ? rewardsByTheme[activeTheme] || [] : [];
  const ActiveThemeComponent = activeThemeConfig?.Component;
  const currentAlert = alertQueue[0];

  return (
    <section className={styles.overlay}>
      {process.env.NODE_ENV === 'development' && (
        <div className={styles.devBackground} style={{ background: devGradient }} />
      )}
      {/* <Listener setCurrentAudio={setCurrentAudio} /> */}
      {activeTheme && (
        <CameraHolder
          afkType={overlayToggle}
          frameClassName={activeThemeConfig?.cameraFrameClassName}
          FrameWrapper={activeThemeConfig?.cameraFrameWrapper}
          mirror={activeThemeConfig?.cameraMirror}
          positionSide={activeThemeConfig?.cameraPositionSide}
          hidden={!showCamera}
        />
      )}
      <AudioWaveform active={showWaveform} restoreMic={!menuOpen} />
      <AudioObject currentAudio={currentAudio} setCurrentAudio={setCurrentAudio} />
      <VideoObject currentVideo={currentVideo} setCurrentVideo={setCurrentVideo} />
      <ChatRelay setIsChatting={setIsChatting} onMessage={setChatMessage} />
      {activeTheme && (
        <>
          <RewardCreator rewards={currentThemeRewards} />
          <EventSubHandler
            rewards={currentThemeRewards}
            onCoinRewardRedeemed={handleCoinRewardRedeemed}
            onTokenRewardRedeemed={handleTokenRewardRedeemed}
            onFollow={handleFollow}
            onSub={handleSub}
            setCurrentAudio={setCurrentAudio}
          />
        </>
      )}
      {ActiveThemeComponent && (
        <ActiveThemeComponent
          alignment={alignment}
          showBartender={showBartender}
          sunkShipArray={sunkShipArray}
          setCurrentAudio={setCurrentAudio}
          showCoin={showCoin}
          onCoinHidden={handleCoinHidden}
          tokens={tokens}
          onTokenDone={handleTokenDone}
          followers={followers}
          subs={subs}
          showingSubs={showingSubs}
          isChatting={isChatting}
          chatMessage={chatMessage}
        />
      )}
      <DiscordImage
        pushedImage={pushedImage}
        setPushedImage={setPushedImage}
        setCurrentAudio={setCurrentAudio}
        isSotTheme={activeTheme === 'SoT'}
      />
      {currentAlert?.type === 'follow' && (
        <FollowMessage key={currentAlert.id} username={currentAlert.username} onDone={handleAlertDone} />
      )}
      {currentAlert?.type === 'sub' && (
        <SubMessage
          key={currentAlert.id}
          username={currentAlert.username}
          message={currentAlert.message}
          onDone={handleAlertDone}
        />
      )}
      {!isLive && (
        <div className={styles.twitchStatus}>
          <img src='/images/disconnect-plug-icon.png' alt='' />
        </div>
      )}

      {menuOpen && (
        <div className={styles.menuWindow}>
          <div className={styles.menuContent}>
            <button className={styles.closeMenu} onClick={closeMenu} />
            <div className={styles.streamTitle}>
              <label htmlFor='streamTitle'>Stream Title</label>
              <textarea
                id='streamTitle'
                rows='3'
                value={streamTitle}
                maxLength='140'
                onChange={(e) => setStreamTitle(e.target.value.replace(/\n/g, ' '))}
              />
              <div className={styles.titleCount}>{streamTitle.length}/140</div>
            </div>

            <div className={styles.gameColumn}>
              <h2>Sea of Thieves</h2>
              <textarea
                placeholder='Enter a message to post to Discord...'
                value={discordMessages.SoT}
                maxLength='175'
                onChange={(e) => setDiscordMessage('SoT', e.target.value)}
              />
              <button disabled={isUpdatingTwitch} onClick={() => handleStreamGame('SoT')}>
                STREAM SEA OF THIEVES
              </button>
            </div>

            <div className={styles.gameColumn}>
              <h2>Arc Raiders</h2>
              <textarea
                placeholder='Enter a message to post to Discord...'
                value={discordMessages.Arc}
                maxLength='175'
                onChange={(e) => setDiscordMessage('Arc', e.target.value)}
              />
              <button disabled={isUpdatingTwitch} onClick={() => handleStreamGame('Arc')}>
                STREAM ARC RAIDERS
              </button>
            </div>

            {twitchUpdateError && <p className={styles.updateError}>{twitchUpdateError}</p>}
          </div>
          <div className={styles.menuActions}>
            <button onClick={fakePostToAnounce}>TEST POST TO DISCORD</button>
            <LogOutButton setLoggedIn={setLoggedIn} redirectTo={window.location.pathname} />
          </div>
        </div>
      )}
      <div className={styles.belowSpace}>
        <button onClick={openMenu}>Open Menu</button>
      </div>
    </section>
  );
}
