# Twitch Alerts

On-screen thank-you messages for follows and subs, each with its own sound. This also covers testing them locally with the Twitch CLI.

## Status

| Alert | Test server | Real Twitch |
| --- | --- | --- |
| Follow | Yes | Yes |
| New sub | Yes | Yes |
| Resub | Yes | Yes, if the person shares it in chat |
| Gift subs | Skipped | Skipped |

- The same code handles test and real events. Only the server it connects to changes.
- Prime subs show the normal sub message, because EventSub doesn't say whether a sub is Prime.
- Twitch doesn't send an event for a resub that isn't shared in chat.
- Gifted subs are skipped so a big gift drop doesn't queue an alert for every recipient.
- Real subs haven't been seen live yet.

## Testing with the Twitch CLI

The [Twitch CLI](https://dev.twitch.tv/docs/cli/) is Twitch's official developer tool. It runs a fake EventSub server on this PC and sends made-up events to it. It needs no Twitch login and doesn't touch the real channel.

Install it once, then open a new terminal so the `twitch` command is found:

```
winget install --id Twitch.TwitchCLI --exact
```

### 1. Start the servers

In one terminal, start the fake Twitch server and leave it running (it uses port 8080):

```
twitch event websocket start-server
```

In another, start the overlay:

```
npm run dev
```

### 2. Open the overlay in test mode

1. Log in at `http://localhost:3001` first. Logging in drops the `?eventsub=test` part of the URL.
2. Open `http://localhost:3001/?eventsub=test` with a theme active. The overlay doesn't connect until there is one.
3. Click the page once. Chrome blocks sound until you do.
4. Look for `Connected to local test EventSub WebSocket` in the browser console.

### 3. Fire events

Run these in a separate terminal:

| Command | Shows |
| --- | --- |
| `twitch event trigger channel.follow --transport=websocket` | "thanks for following!" |
| `twitch event trigger channel.subscribe --transport=websocket` | "thanks for subscribing!" |
| `twitch event trigger channel.subscription.message --transport=websocket` | "thanks for N months!" (the CLI makes up the number) |

To test the Arc raider token, switch to the Arc theme and run:

```
twitch event trigger channel.channel_points_custom_reward_redemption.add --transport=websocket --item-name="Toss a Space Buck to your Raider"
```

- `--item-name` must match the reward title in `config/rewards/arc.js`.
- Add `--count=5` to launch several tokens at once. Each redemption gets its own token and sound.

For all of these commands:

- `--transport=websocket` is required. Without it, the CLI uses webhooks and the overlay gets nothing.
- For follows and subs, add `--count=3` to fire several at once and check that they queue.
- The name is always `testFromUser`.

### What test mode changes

- The overlay connects to `ws://127.0.0.1:8080/ws` instead of Twitch, so real follows, subs and channel point redemptions don't come through.
- Channel point rewards still sync with the real Twitch channel.

## How it works

1. `EventSubHandler` receives the event and calls `onFollow` or `onSub` with the name (and the message, for subs).
2. `Overlay` adds it to `alertQueue`. Alerts play one at a time, so they never overlap.
3. `FollowMessage` or `SubMessage` plays its animation and sound, then removes itself.

| | Follow | Sub |
| --- | --- | --- |
| Animation | Letters, then words, flicker in at random | Letters, then words, fly out from the center |
| Total time | 7.4s | 7.6s |
| Sound (in the S3 bucket) | `audio/follow.mp3` | `audio/subscribe.mp3` |
| Volume | `FOLLOW_VOLUME` in `FollowMessage.js` | `SUB_VOLUME` in `SubMessage.js` |

Text size, opacity, position and hold time are in `FollowMessage.module.scss` and `SubMessage.module.scss`. The sound stops when the message disappears.

## Troubleshooting

- **Nothing shows:** check that the fake server is running, the URL has `?eventsub=test`, and a theme is active.
- **No sound:** click the page, then fire the event again. If it fails, the console shows `Unable to play follow sound` or `Unable to play sub sound`.

## Files

- `components/EventSubHandler.js`: Twitch and test server connection
- `components/Overlay.js`: alert queue
- `components/FollowMessage.js`, `components/FollowMessage.module.scss`
- `components/SubMessage.js`, `components/SubMessage.module.scss`
