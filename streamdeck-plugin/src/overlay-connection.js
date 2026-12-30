import { EventEmitter } from 'node:events';

const DEFAULT_TIMINGS = {
  request: 30000, // How often to ask the overlay for its state. Also keeps quiet connections from being closed.
  offline: 75000, // No report from the overlay for this long means it's offline.
  silence: 75000, // No data at all for this long means the connection is dead.
  firstRetry: 1000,
  maxRetry: 30000,
};

// Listens to Murray's /overlay-events and sends commands through /crewBoard/pushSound.
// Emits 'change' with { online, overlayToggle } when what the overlay is showing changes.
export default class OverlayConnection extends EventEmitter {
  constructor(logger, timings = {}) {
    super();
    this.logger = logger;
    this.timings = { ...DEFAULT_TIMINGS, ...timings };
    this.state = { online: false, overlayToggle: '' };
    this.controller = null;
  }

  // Connects, replacing any earlier connection.
  start(serverUrl, uid) {
    this.stop();
    this.serverUrl = serverUrl;
    this.uid = uid;
    this.controller = new AbortController();
    this.requestTimer = setInterval(() => this.requestState(), this.timings.request);
    this.listen(this.controller.signal);
  }

  stop() {
    this.controller?.abort();
    clearInterval(this.requestTimer);
    clearTimeout(this.offlineTimer);
    this.setState({ online: false, overlayToggle: '' });
  }

  async send(theEvent, theTarget = '') {
    const response = await fetch(`${this.serverUrl}/crewBoard/pushSound`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theEvent, theTarget, theValue: '', uid: this.uid }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      throw new Error(`${theEvent} failed with status ${response.status}`);
    }
  }

  async requestState() {
    try {
      await this.send('requestState');
    } catch (error) {
      this.logger.warn(`Could not ask for the overlay state: ${error.message}`);
    }
  }

  // Keeps a connection open until stop() is called, waiting longer after each failed attempt.
  async listen(stopSignal) {
    let retryDelay = this.timings.firstRetry;

    while (!stopSignal.aborted) {
      try {
        await this.readEvents(stopSignal, () => {
          retryDelay = this.timings.firstRetry;
        });
        this.logger.warn('The server closed the connection');
      } catch (error) {
        if (!stopSignal.aborted) {
          this.logger.warn(`Connection lost: ${error.message}`);
        }
      }

      if (!stopSignal.aborted) {
        const delay = retryDelay;
        await new Promise((resolve) => setTimeout(resolve, delay));
        retryDelay = Math.min(retryDelay * 2, this.timings.maxRetry);
      }
    }
  }

  // Resolves when the server closes the connection, and throws if it fails or goes silent.
  async readEvents(stopSignal, onConnected) {
    const silence = new AbortController();
    const onSilence = () => silence.abort(new Error('no data from the server'));
    let silenceTimer = setTimeout(onSilence, this.timings.silence);

    try {
      const response = await fetch(`${this.serverUrl}/overlay-events`, {
        headers: { Accept: 'text/event-stream' },
        signal: AbortSignal.any([stopSignal, silence.signal]),
      });
      if (!response.ok) {
        throw new Error(`status ${response.status}`);
      }

      this.logger.info(`Connected to ${this.serverUrl}`);
      onConnected();
      this.requestState();

      const decoder = new TextDecoder();
      let buffer = '';
      for await (const chunk of response.body) {
        clearTimeout(silenceTimer);
        silenceTimer = setTimeout(onSilence, this.timings.silence);

        buffer += decoder.decode(chunk, { stream: true });
        const messages = buffer.split('\n\n');
        buffer = messages.pop();
        messages.forEach((message) => this.handleMessage(message));
      }
    } finally {
      clearTimeout(silenceTimer);
    }
  }

  handleMessage(message) {
    if (!message.startsWith('data: ')) {
      return;
    }

    let data;
    try {
      data = JSON.parse(message.slice('data: '.length));
    } catch (error) {
      this.logger.warn(`Skipped an unreadable event: ${error.message}`);
      return;
    }

    if (data?.uid !== this.uid || data.theEvent !== 'overlayState') {
      return;
    }

    clearTimeout(this.offlineTimer);
    this.offlineTimer = setTimeout(() => this.setState({ online: false, overlayToggle: '' }), this.timings.offline);
    this.setState({ online: true, overlayToggle: data.theValue?.overlayToggle || '' });
  }

  setState(state) {
    if (state.online === this.state.online && state.overlayToggle === this.state.overlayToggle) {
      return;
    }

    this.state = state;
    this.logger.info(state.online ? `Overlay is showing: ${state.overlayToggle || 'camera'}` : 'Overlay is offline');
    this.emit('change', state);
  }
}
