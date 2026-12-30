# Stream Deck Plugin Plan

Status (2026-12-30): step 1 is done and tested locally, not yet in OBS. Step 2 is done, except for the Vercel preview deploy. Step 3 is done and tested, but the live overlay won't report until step 1 is deployed. Step 4 is built and passes automated tests, but hasn't been tried on the real Stream Deck yet. Step 5 is not started.

To work on the plugin, run these in `streamdeck-plugin/`: `npm install` and `npm run link` once per PC, then `npm run build` followed by `npx streamdeck restart com.chenzorama.overlay` after changes.

A personal Stream Deck plugin for this overlay. Its keys show what the overlay is really doing: press AFK and the key gets an outline, press it again and it turns off. If something else changes the overlay, the key follows.

## Decisions so far

- It's a separate plugin, not part of `com.sotshiplog.buttons`.
- It lives in this repo, in `streamdeck-plugin/`, so event names change in one commit with the overlay.
- It uses the existing push API (see `push-api.md`). sot-logger (Murray) only passes messages along and needs no changes.
- The plugin can have its own packages inside `streamdeck-plugin/`, as long as it doesn't affect the Vercel build.
- The overlay runs in OBS as a browser source, so `window.obsstudio` can identify the live one.
- Plugin ID: `com.chenzorama.overlay`.

## How it works

```
Key press  -> plugin POSTs overlayToggle -> Murray -> overlay switches
Overlay    -> POSTs overlayState         -> Murray -> plugin lights the right key
Plugin     -> POSTs requestState         -> Murray -> overlay replies with overlayState
```

Commands and replies all go out through `POST /crewBoard/pushSound` and come back on `GET /overlay-events`. Murray already sends any `theEvent` to every listener.

The overlay is the only source of truth. The plugin never assumes a press worked; it waits for `overlayState`.

### New events

| `theEvent` | Sent by | `theTarget` | `theValue` |
| --- | --- | --- | --- |
| `requestState` | plugin | `""` | `""` |
| `overlayState` | overlay | `""` | `{ "overlayToggle": "afk" }` |

`theValue` is an object so camera, waveform, bartender and theme can be added later without a new event. Both events use the same `uid` as the other commands.

## Step 1: Overlay reports its state

File: `components/Overlay.js`

1. Keep the current `overlayToggle` in a ref, the same way `streamDescriptionRef` works. The `/overlay-events` handler is set up once and would otherwise see an old value.
2. Add a function that POSTs `overlayState` to `${murrayURL}/crewBoard/pushSound`. Send `null` (the starting value) as `""`.
3. Call it when `overlayToggle` changes, when the event connection opens or reopens, and when `requestState` arrives.
4. Only report when running inside OBS (`window.obsstudio` exists), so an open browser tab can't contradict the live overlay. Allow `?reportState=1` for testing in a browser.

Also add both events to `push-api.md` and `OVERLAY.md`.

**Check:** with sot-logger on port 3000 and the overlay at `http://localhost:3001/?reportState=1`, POST `requestState` and watch for `overlayState` on `http://localhost:3000/overlay-events`. Then POST `overlayToggle` with `afk` and confirm a new `overlayState` follows. Also confirm sot-logger's own pages ignore the new events.

## Step 2: Create the plugin

```
streamdeck-plugin/
  package.json                  own dependencies, separate from the overlay's
  rollup.config.mjs
  src/plugin.js                 startup
  src/overlay-connection.js     events in, commands out, current state
  src/actions/overlay-toggle.js the key
  com.chenzorama.overlay.sdPlugin/  manifest, icons, settings page
```

- Start from the setup in `E:\sites\basic-simple-plugin`, but in plain JavaScript to match this repo.
- Needs its own packages: `@elgato/streamdeck`, plus Rollup and the Elgato CLI for building. Nothing is added to the overlay's `package.json`.
- Update `.gitignore` for the plugin's `node_modules`, `bin` and `logs` (the current `/node_modules` rule only covers the repo root).
- Keep it away from Vercel: add a `.vercelignore` containing `streamdeck-plugin`, so the folder is left out of deploys. Don't set up npm workspaces or import plugin code from the overlay, so Vercel only installs and builds the overlay.
- The plugin ID can't easily change once keys are placed.

**Check:** the plugin builds, shows up in Stream Deck after `streamdeck link`, and `npm run build` for the overlay still passes with no changes to its `package.json` or `package-lock.json`. Then push a branch and confirm the Vercel preview deploy succeeds before merging.

## Step 3: Connect to the events

File: `src/overlay-connection.js`

1. Read `/overlay-events` with Node's built-in `fetch`, so no extra package is needed.
2. Reconnect after a drop, waiting a little longer after each failure (up to about 30 seconds).
3. Send `requestState` on every connect, then every 30 seconds.
4. If there's no `overlayState` for about 75 seconds, treat the overlay as offline.
5. Ignore messages with a different `uid`.

The 30-second request matters. Murray sends no keepalive, and Heroku is expected to close connections that are quiet for about 55 seconds (confirm this in testing). Events sent during a reconnect are lost. Regular traffic should keep both the plugin's and the overlay's connections open.

Server URL and `uid` are plugin-wide settings, defaulting to the live server. The server (live or local) can be changed in any key's settings and applies to all keys. The plugin and overlay must use the same server.

**Check:** the plugin log shows state changes. Stop and restart sot-logger and confirm it recovers by itself.

## Step 4: The Overlay Toggle key

One key type, with a dropdown for `afk`, `family`, `whiskey` or `skullvatar`.

| Overlay is showing | Key looks | Press sends |
| --- | --- | --- |
| This key's target | Green outline and title | `overlayToggle` with `""` |
| Anything else | Normal | `overlayToggle` with this target |
| Offline or unknown | Dimmed | Nothing; shows the alert icon |

- Use two manifest states (off and on) so each can have its own icon in the Stream Deck app.
- Turn off Stream Deck's automatic state switching (`DisableAutomaticStates`), so only `overlayState` changes the look.
- Only one of these keys can be lit at a time, because the overlay only has one `overlayToggle` value.
- Dimming uses an image set by the plugin, so it won't show on keys with a custom icon. The alert icon still will.

**Check:**

- AFK lights when pressed and goes out when pressed again.
- Pressing Whiskey while AFK is on moves the outline to Whiskey.
- The old API Ninja keys still work, and the new keys follow them.
- Reloading the overlay turns the outline off.
- Closing the overlay dims the keys.

## Extra: Timer key

One key replaces separate 60, 90 and 120 second timers. File: `src/actions/timer.js`. It doesn't use the overlay or sot-logger.

- Tap to cycle through 60 (Meat), 90 (Trophy) and 120 (Kraken). The countdown starts 1.2 seconds after the last tap.
- Tap while it's running or finished to reset it.
- It keeps counting while another page is showing, but not through a plugin or Stream Deck restart.
- At the end it flashes for 8 seconds and plays the Windows chimes sound, which can be turned off in the key's settings.
- A custom icon on the key hides the countdown.

## Step 5: Go live

1. Deploy the overlay to Vercel and refresh the browser source in OBS.
2. Point the plugin at the live server and repeat the step 4 checks in OBS.
3. Replace the four API Ninja keys on page 1, row 3 (`afk`, `family`, `whiskey`, clear). The clear key is no longer needed, which frees a slot.

The layout from before this work is backed up in `C:\Users\chenz\Documents\StreamDeckBackups\ProfilesV3_2026-12-30_155154`.

## Later

- Toggle keys for camera, waveform and bartender, replacing the separate on and off keys.
- A theme key that lights for the active theme.

Each needs one more field in `overlayState` and one more option in the plugin.

## Known limits

- If sot-logger is down, the keys don't work. That's already true of the API Ninja keys.
- `pushSound` has no login that we've seen, so anyone with the URL and `uid` can send events, including a false `overlayState`. This isn't new.
