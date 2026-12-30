import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import streamDeck, { SingletonAction } from '@elgato/streamdeck';

const DURATIONS = [60, 90, 120];
const LABELS = { 60: 'Meat', 90: 'Trophy', 120: 'Kraken' };
const CHOOSE_DELAY = 1200; // The countdown starts this long after the last tap.
const FLASH_INTERVAL = 400;
const FLASH_COUNT = 20;
const WARNING_SECONDS = 10;

const DARK = '#15181d';
const GREEN = '#39e07a';
const ORANGE = '#ffa62b';
const RED = '#d3222a';
const TRACK = '#343a42';

// The picture for each duration, embedded because key images can't load other files.
const PICTURES = Object.fromEntries(
  DURATIONS.map((duration) => {
    const file = path.join(import.meta.dirname, '..', 'imgs', 'actions', 'timer', `${duration}.jpg`);
    return [duration, `data:image/jpeg;base64,${readFileSync(file, 'base64')}`];
  })
);

const drawKey = (background, content) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" fill="${background}"/>${content}</svg>`;

// Draws a dark outline behind the text so it stays readable over a picture.
const drawText = (text, size, y) => {
  const attributes = `x="72" y="${y}" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="${size}"`;
  const outline = `<text ${attributes} fill="#000000" stroke="#000000" stroke-width="7" stroke-linejoin="round">${text}</text>`;
  return `${outline}<text ${attributes} fill="#ffffff">${text}</text>`;
};

const drawPicture = (duration, dimming) =>
  `<image width="144" height="144" xlink:href="${PICTURES[duration]}"/><rect width="144" height="144" fill="#000000" fill-opacity="${dimming}"/>`;

// Draws a ring that empties as the fraction goes from 1 to 0.
const drawRing = (fraction, color) => {
  const angle = Math.min(fraction, 0.999) * 2 * Math.PI;
  const x = 72 + 60 * Math.sin(angle);
  const y = 72 - 60 * Math.cos(angle);
  const largeArc = angle > Math.PI ? 1 : 0;
  const track = `<circle cx="72" cy="72" r="60" fill="none" stroke="${TRACK}" stroke-width="10"/>`;
  const arc = `<path d="M72 12A60 60 0 ${largeArc} 1 ${x.toFixed(2)} ${y.toFixed(
    2
  )}" fill="none" stroke="${color}" stroke-width="10"/>`;
  return fraction > 0 ? track + arc : track;
};

// One dot per duration, with the chosen one lit.
const drawDots = (duration) =>
  DURATIONS.map((option, index) => {
    const color = option === duration ? GREEN : TRACK;
    return `<circle cx="${48 + index * 24}" cy="126" r="6" fill="${color}"/>`;
  }).join('');

const playSound = () => {
  const file = path.join(process.env.SystemRoot, 'Media', 'chimes.wav');
  const command = `(New-Object Media.SoundPlayer '${file}').PlaySync()`;
  const player = spawn('powershell.exe', ['-NoProfile', '-Command', command], { windowsHide: true, stdio: 'ignore' });
  player.on('error', (error) => streamDeck.logger.error(`Could not play the timer sound: ${error.message}`));
};

// Tap to cycle through the durations. The countdown starts shortly after the last tap,
// and a tap while it's running or finished resets it.
export default class Timer extends SingletonAction {
  manifestId = 'com.chenzorama.overlay.timer';

  // Kept by key id when the key is hidden, so a countdown carries on while another page is showing.
  timers = new Map();

  onWillAppear(ev) {
    const timer = this.timers.get(ev.action.id) || { phase: 'idle' };
    timer.key = ev.action;
    timer.visible = true;
    timer.sound = ev.payload.settings.sound !== false;
    this.timers.set(ev.action.id, timer);
    this.render(timer);
  }

  onWillDisappear(ev) {
    const timer = this.timers.get(ev.action.id);
    if (timer) {
      timer.visible = false;
    }
  }

  onDidReceiveSettings(ev) {
    const timer = this.timers.get(ev.action.id);
    if (timer) {
      timer.sound = ev.payload.settings.sound !== false;
    }
  }

  onKeyDown(ev) {
    const timer = this.timers.get(ev.action.id);
    if (!timer) {
      return;
    }

    if (timer.phase === 'idle' || timer.phase === 'choosing') {
      this.chooseNext(timer);
    } else {
      this.reset(timer);
    }
  }

  chooseNext(timer) {
    clearTimeout(timer.timeout);
    const nextIndex = timer.phase === 'choosing' ? DURATIONS.indexOf(timer.duration) + 1 : 0;
    timer.phase = 'choosing';
    timer.duration = DURATIONS[nextIndex % DURATIONS.length];
    timer.timeout = setTimeout(() => this.startCountdown(timer), CHOOSE_DELAY);
    this.render(timer);
  }

  startCountdown(timer) {
    timer.phase = 'running';
    timer.endsAt = Date.now() + timer.duration * 1000;
    this.tick(timer);
  }

  // Works from the end time rather than counting ticks, so the countdown can't drift.
  tick(timer) {
    const remaining = timer.endsAt - Date.now();
    if (remaining <= 0) {
      this.finish(timer);
      return;
    }

    timer.seconds = Math.ceil(remaining / 1000);
    this.render(timer);
    timer.timeout = setTimeout(() => this.tick(timer), remaining - (timer.seconds - 1) * 1000);
  }

  finish(timer) {
    timer.phase = 'done';
    timer.flashes = 0;
    if (timer.sound) {
      playSound();
    }
    this.flash(timer);
  }

  flash(timer) {
    if (timer.flashes >= FLASH_COUNT) {
      this.reset(timer);
      return;
    }

    timer.flashes += 1;
    this.render(timer);
    timer.timeout = setTimeout(() => this.flash(timer), FLASH_INTERVAL);
  }

  reset(timer) {
    clearTimeout(timer.timeout);
    timer.phase = 'idle';
    this.render(timer);
  }

  async render(timer) {
    if (!timer.visible) {
      return;
    }

    try {
      const svg = this.draw(timer);
      await timer.key.setImage(svg ? `data:image/svg+xml,${encodeURIComponent(svg)}` : undefined);
    } catch (error) {
      streamDeck.logger.error(`Could not draw the timer: ${error.message}`);
    }
  }

  // Returns nothing when idle, so the key goes back to its normal icon.
  draw(timer) {
    switch (timer.phase) {
      case 'choosing':
        return drawKey(
          DARK,
          drawPicture(timer.duration, 0.15) +
            drawText(timer.duration, 60, 68) +
            drawText(LABELS[timer.duration], 32, 104) +
            drawDots(timer.duration)
        );
      case 'running': {
        const color = timer.seconds <= WARNING_SECONDS ? ORANGE : GREEN;
        return drawKey(
          DARK,
          drawPicture(timer.duration, 0.45) +
            drawRing(timer.seconds / timer.duration, color) +
            drawText(timer.seconds, 48, 80) +
            drawText(LABELS[timer.duration], 25, 106)
        );
      }
      case 'done':
        return drawKey(
          timer.flashes % 2 ? RED : DARK,
          drawText('TIME', 48, 74) + drawText(LABELS[timer.duration], 32, 110)
        );
      default:
        return undefined;
    }
  }
}
