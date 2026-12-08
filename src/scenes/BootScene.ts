import Phaser from 'phaser';
import { buildTextures, preloadFinalArt } from '../art/textures';
import { loadHd } from '../art/hd';

/** Generates/loads textures, then hands control to the HTML main menu. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    preloadFinalArt(this);
    // Hi-res gore parts (severed heads, limbs, weapons, blood pools) from the art pipeline.
    this.load.spritesheet('gore_hd', 'assets/hd/gore.png', { frameWidth: 64, frameHeight: 64 });
  }

  create(): void {
    buildTextures(this);
    this.game.events.emit('battlemage-ready');
    // Hi-res character atlases stream in behind the menu; this scene stays alive so the loader keeps running.
    loadHd(this);
  }
}
