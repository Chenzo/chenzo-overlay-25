'use client';
import { useEffect, useRef, useState } from 'react';

const EVENTSUB_URL = 'wss://eventsub.wss.twitch.tv/ws';
// Local Twitch CLI mock server (twitch event websocket start-server), used with ?eventsub=test
const EVENTSUB_TEST_URL = 'ws://127.0.0.1:8080/ws';

export default function EventSubHandler({
  rewards,
  onCoinRewardRedeemed,
  onTokenRewardRedeemed,
  onFollow,
  onSub,
  setCurrentAudio,
}) {
  const [isInitialized, setIsInitialized] = useState(false);
  // Kept in a ref so the WebSocket (set up once below) always matches against the
  // current theme's rewards without needing to reconnect when the theme changes.
  const rewardsRef = useRef(rewards);

  useEffect(() => {
    rewardsRef.current = rewards;
  }, [rewards]);

  useEffect(() => {
    const accessToken = localStorage.getItem('twitchAccessToken');
    const clientId = process.env.NEXT_PUBLIC_TWITCH_CLIENT_ID;
    const broadcasterId = process.env.NEXT_PUBLIC_TWITCH_USERID;

    if (!accessToken || !clientId || !broadcasterId) {
      console.log('Missing credentials for EventSub');
      return;
    }

    // Prevent multiple initializations
    if (isInitialized) {
      console.log('EventSub already initialized, skipping...');
      return;
    }

    const isTestMode = new URLSearchParams(window.location.search).get('eventsub') === 'test';

    setIsInitialized(true);
    let ws = null;
    let reconnectTimer = null;

    const connectWebSocket = () => {
      // Connect to EventSub WebSocket
      ws = new WebSocket(isTestMode ? EVENTSUB_TEST_URL : EVENTSUB_URL);

      ws.onopen = () => {
        console.log(`Connected to ${isTestMode ? 'local test' : 'Twitch'} EventSub WebSocket`);
      };

      ws.onmessage = async (event) => {
        const data = JSON.parse(event.data);
        console.log('EventSub message received:', data);

        // Handle welcome message
        if (data.metadata?.message_type === 'session_welcome') {
          const sessionId = data.payload?.session?.id;
          console.log('Session ID received:', sessionId);

          // The mock server sends every triggered event without needing subscriptions
          if (isTestMode) return;

          const broadcasterCondition = { broadcaster_user_id: broadcasterId };
          const followCondition = { ...broadcasterCondition, moderator_user_id: broadcasterId };
          await subscribeToEvent('channel.follow', '2', followCondition, sessionId, accessToken, clientId);
          await subscribeToEvent('channel.subscribe', '1', broadcasterCondition, sessionId, accessToken, clientId);
          await subscribeToEvent(
            'channel.subscription.message',
            '1',
            broadcasterCondition,
            sessionId,
            accessToken,
            clientId
          );

          // Subscribe to channel point redemptions
          await subscribeToChannelPointRedemptions(ws, sessionId, broadcasterId, accessToken, clientId);
        }

        // Handle notification messages
        if (data.metadata?.message_type === 'notification') {
          const payload = data.payload;

          if (payload.subscription?.type === 'channel.follow') {
            console.log('Follow detected:', payload.event);
            onFollow({ id: data.metadata.message_id, username: payload.event.user_name });
          }

          // Gifted subs are skipped so a big gift drop doesn't queue an alert for every recipient
          if (payload.subscription?.type === 'channel.subscribe' && !payload.event.is_gift) {
            console.log('Sub detected:', payload.event);
            onSub({
              id: data.metadata.message_id,
              username: payload.event.user_name,
              message: 'thanks for subscribing!',
            });
          }

          if (payload.subscription?.type === 'channel.subscription.message') {
            console.log('Resub detected:', payload.event);
            onSub({
              id: data.metadata.message_id,
              username: payload.event.user_name,
              message: `thanks for ${payload.event.cumulative_months} months!`,
            });
          }

          if (payload.subscription?.type === 'channel.channel_points_custom_reward_redemption.add') {
            const redemption = payload.event;
            console.log('Channel point redemption detected:', redemption);

            // Check if this is any of the active theme's configured rewards
            const matchedReward = rewardsRef.current.find(
              (reward) => redemption.reward.title.toLowerCase() === reward.title.toLowerCase()
            );

            if (matchedReward) {
              console.log(`${matchedReward.title.toUpperCase()} REDEMPTION DETECTED!`);
              console.log('Redeemed by:', redemption.user_name);
              console.log('Cost:', redemption.reward.cost);
              console.log('Animation type:', matchedReward.animation.type);

              // Handle different animation types
              if (matchedReward.animation.type === 'ancient-coin') {
                onCoinRewardRedeemed(); // This triggers the AncientCoin component (which handles its own audio)
              } else if (matchedReward.animation.type === 'raider-token') {
                onTokenRewardRedeemed(); // This triggers the RaiderToken component
                if (matchedReward.animation.audioObject) {
                  console.log(`-- Playing AudioObject: ${matchedReward.animation.audioObject}`);
                  setCurrentAudio(matchedReward.animation.audioObject);
                }
              } else if (matchedReward.animation.type === 'audioonly' && matchedReward.animation.audioObject) {
                console.log(`-- Playing AudioObject: ${matchedReward.animation.audioObject}`);
                setCurrentAudio(matchedReward.animation.audioObject);
              }
            }
          }
        }

        // Handle subscription status
        if (data.metadata?.message_type === 'subscription_create') {
          console.log('Subscription created successfully');
        }

        // Handle subscription failures
        if (data.metadata?.message_type === 'subscription_create_failed') {
          console.error('Subscription creation failed:', data.payload);
        }

        // Handle session revocations
        if (data.metadata?.message_type === 'session_revoke') {
          console.error('Session revoked:', data.payload);
        }

        // Handle session keepalive
        if (data.metadata?.message_type === 'session_keepalive') {
          console.log('Keepalive received');
        }
      };

      ws.onerror = (error) => {
        console.error('EventSub WebSocket error:', error);
        console.log('This error is usually harmless - the connection will retry automatically');
      };

      ws.onclose = () => {
        console.log('EventSub WebSocket disconnected');

        // Attempt to reconnect after 5 seconds
        reconnectTimer = setTimeout(() => {
          console.log('Attempting to reconnect to EventSub...');
          connectWebSocket();
        }, 5000);
      };
    };

    const subscribeToEvent = async (type, version, condition, sessionId, accessToken, clientId) => {
      try {
        const response = await fetch('https://api.twitch.tv/helix/eventsub/subscriptions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Client-Id': clientId,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            type,
            version,
            condition,
            transport: {
              method: 'websocket',
              session_id: sessionId,
            },
          }),
        });

        if (response.ok) {
          console.log(`EventSub subscription created for ${type}`);
        } else {
          const errorData = await response.json();
          console.error(`Failed to create ${type} subscription:`, errorData);
        }
      } catch (error) {
        console.error(`Error creating ${type} subscription:`, error);
      }
    };

    const subscribeToChannelPointRedemptions = async (ws, sessionId, broadcasterId, accessToken, clientId) => {
      try {
        // First, get existing subscriptions
        const listResponse = await fetch('https://api.twitch.tv/helix/eventsub/subscriptions', {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Client-Id': clientId,
          },
        });

        if (listResponse.ok) {
          const subscriptions = await listResponse.json();
          console.log('Current subscriptions:', subscriptions.data?.length || 0);

          // Delete existing channel point redemption subscriptions
          for (const sub of subscriptions.data || []) {
            if (sub.type === 'channel.channel_points_custom_reward_redemption.add') {
              console.log('Deleting existing subscription:', sub.id);
              await fetch(`https://api.twitch.tv/helix/eventsub/subscriptions?id=${sub.id}`, {
                method: 'DELETE',
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Client-Id': clientId,
                },
              });
            }
          }
        }

        // Wait a moment for deletions to process
        await new Promise((resolve) => setTimeout(resolve, 1000));

        // Create the new subscription
        const response = await fetch('https://api.twitch.tv/helix/eventsub/subscriptions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Client-Id': clientId,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            type: 'channel.channel_points_custom_reward_redemption.add',
            version: '1',
            condition: {
              broadcaster_user_id: broadcasterId,
            },
            transport: {
              method: 'websocket',
              session_id: sessionId,
            },
          }),
        });

        if (response.ok) {
          const data = await response.json();
          console.log('EventSub subscription created for reward detection:', data);
        } else {
          const errorData = await response.json();
          console.error('Failed to create EventSub subscription:', errorData);
        }
      } catch (error) {
        console.error('Error creating EventSub subscription:', error);
      }
    };

    // Start the connection with a small delay to ensure page is ready
    const connectTimer = setTimeout(() => {
      connectWebSocket();
    }, 1000);

    // Cleanup function
    return () => {
      console.log('Cleaning up EventSub connection...');

      clearTimeout(connectTimer);

      if (ws) {
        // Stop onclose from reconnecting after cleanup, which would show every follow twice
        ws.onclose = null;
        ws.close();
      }

      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }

      setIsInitialized(false);
    };
  }, []); // Empty dependency array to prevent re-initialization

  return null; // This component doesn't render anything
}
