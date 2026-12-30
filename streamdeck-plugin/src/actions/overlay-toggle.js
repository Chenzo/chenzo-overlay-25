import streamDeck, { SingletonAction } from '@elgato/streamdeck';

const DEFAULT_TARGET = 'afk';
const LABELS = { afk: 'AFK', family: 'Family', whiskey: 'Whiskey', skullvatar: 'Skull' };
const OFFLINE_IMAGE = 'imgs/actions/overlay-toggle/key-offline.svg';

export default class OverlayToggle extends SingletonAction {
  manifestId = 'com.chenzorama.overlay.toggle';

  constructor(connection) {
    super();
    this.connection = connection;
    this.targets = new Map(); // Overlay chosen for each visible key, by key id
    connection.on('change', () => this.actions.forEach((key) => this.render(key)));
  }

  onWillAppear(ev) {
    return this.updateTarget(ev);
  }

  onDidReceiveSettings(ev) {
    return this.updateTarget(ev);
  }

  onWillDisappear(ev) {
    this.targets.delete(ev.action.id);
  }

  // The key doesn't change here. It waits for the overlay to report what it's really showing.
  async onKeyDown(ev) {
    const { online, overlayToggle } = this.connection.state;
    const target = ev.payload.settings.target || DEFAULT_TARGET;

    if (!online) {
      await ev.action.showAlert();
      return;
    }

    try {
      await this.connection.send('overlayToggle', overlayToggle === target ? '' : target);
    } catch (error) {
      streamDeck.logger.error(`Could not toggle ${target}: ${error.message}`);
      await ev.action.showAlert();
    }
  }

  async updateTarget(ev) {
    const target = ev.payload.settings.target || DEFAULT_TARGET;
    this.targets.set(ev.action.id, target);
    await this.render(ev.action);
  }

  async render(key) {
    const { online, overlayToggle } = this.connection.state;
    const target = this.targets.get(key.id);
    const isOn = online && overlayToggle === target;

    await key.setTitle(isOn ? LABELS[target] : '');
    await key.setImage(online ? undefined : OFFLINE_IMAGE);
    await key.setState(isOn ? 1 : 0);
  }
}
