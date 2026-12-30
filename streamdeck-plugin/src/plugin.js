import streamDeck from '@elgato/streamdeck';

import OverlayToggle from './actions/overlay-toggle.js';
import Timer from './actions/timer.js';
import OverlayConnection from './overlay-connection.js';

const DEFAULT_SERVER_URL = 'https://www.sotshiplog.com';
const DEFAULT_UID = 'teaxc64in';

streamDeck.logger.setLevel('info');

const connection = new OverlayConnection(streamDeck.logger);

const connectToOverlay = (settings) => {
  const serverUrl = (settings.serverUrl || DEFAULT_SERVER_URL).replace(/\/+$/, '');
  connection.start(serverUrl, settings.uid || DEFAULT_UID);
};

streamDeck.actions.registerAction(new OverlayToggle(connection));
streamDeck.actions.registerAction(new Timer());

streamDeck.settings.onDidReceiveGlobalSettings((ev) => connectToOverlay(ev.settings));

await streamDeck.connect();
connectToOverlay(await streamDeck.settings.getGlobalSettings());
