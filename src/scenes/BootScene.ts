import Phaser from 'phaser';
import { buildTextures, preloadFinalArt } from '../art/textures';

/** Generates/loads textures, then hands control to the HTML main menu. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    preloadFinalArt(this);
  }

  create(): void {
    buildTextures(this);
    this.game.events.emit('battlemage-ready');
  }
}
