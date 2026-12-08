import '@fontsource/press-start-2p/400.css';
import './ui/styles.css';
import Phaser from 'phaser';
import { audio } from './audio/audio';
import { ARENA } from './config/balance';
import { initialScale } from './core/quality';
import { loadSave } from './core/save';
import { InputManager } from './game/input';
import { BootScene } from './scenes/BootScene';
import { GuestScene } from './scenes/GuestScene';
import { GameScene } from './scenes/GameScene';
import { App } from './ui/app';

const root = document.getElementById('game-root')!;
const input = new InputManager(root);
const BOOT_SCALE = initialScale(loadSave().settings.graphics);

try {
  audio.voiceAnnouncer = localStorage.getItem('battle-mage.voice') !== '0';
} catch {
  /* storage blocked */
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: root,
  width: ARENA.width * BOOT_SCALE,
  height: ARENA.height * BOOT_SCALE,
  backgroundColor: '#05030a',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  disableContextMenu: true,
  banner: false,
  fps: { target: 60, smoothStep: true },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: { mouse: { preventDefaultWheel: false }, touch: { capture: false } },
  render: { powerPreference: 'high-performance', batchSize: 4096 },
  scene: [BootScene, GameScene, GuestScene],
});

game.registry.set('input', input);

game.events.once('battlemage-ready', () => {
  // Wait for the pixel font so canvas text renders crisply.
  const start = () => {
    document.getElementById('loading')?.remove();
    const app = new App(game, input);
    (window as unknown as { __APP?: App }).__APP = app;
  };
  if (document.fonts?.load) {
    Promise.race([document.fonts.load('8px "Press Start 2P"'), new Promise((r) => setTimeout(r, 1500))]).then(start, start);
  } else start();
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Offline install: Share → Add to Home Screen (iOS) or Install app (Android/desktop) and it launches without a connection.
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* private mode or unsupported: plays online as usual */
    });
  });
}
