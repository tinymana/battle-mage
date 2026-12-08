/**
 * Over-the-top screen juice: hit-stop freeze frames, barrel "shockwave" punch,
 * colour-matrix flashes, a vignette, and blood splattering onto the screen
 * glass (drawn by the HTML UI). Everything is cosmetic and can be turned off
 * in Options → SCREEN EFFECTS (shake has its own switch).
 */
import Phaser from 'phaser';
import { ui } from '../ui/bus';

export class Juice {
  enabled = true;
  /** Seconds of freeze left (the sim skips while this is > 0). */
  hitStop = 0;
  private punch = 0;
  private flashT = 0;
  private flashKind: 'white' | 'red' | 'gold' | 'mono' = 'white';
  private barrel?: Phaser.FX.Barrel;
  private cm?: Phaser.FX.ColorMatrix;
  private bloodBudget = 6;

  constructor(scene: Phaser.Scene) {
    const cam = scene.cameras.main;
    if (scene.game.renderer.type === Phaser.WEBGL && cam.postFX) {
      // Full-screen passes only run while they're doing something (see update).
      this.barrel = cam.postFX.addBarrel(1);
      this.cm = cam.postFX.addColorMatrix();
      this.barrel.active = false;
      this.cm.active = false;
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.punch = 0;
      this.flashT = 0;
      if (this.barrel) this.barrel.amount = 1;
      this.cm?.reset();
    }
  }

  /** Freeze the action for `ms` milliseconds (big hits, kills, explosions). */
  stop(ms: number): void {
    if (!this.enabled) return;
    this.hitStop = Math.max(this.hitStop, ms / 1000);
  }

  /** Shockwave bulge of the whole screen, 0..1. */
  kick(amount: number): void {
    if (!this.enabled) return;
    this.punch = Math.min(1.2, Math.max(this.punch, amount));
  }

  flash(kind: 'white' | 'red' | 'gold' | 'mono', seconds = 0.12): void {
    if (!this.enabled) return;
    this.flashKind = kind;
    this.flashT = Math.max(this.flashT, seconds);
  }

  /** Blood on the screen glass (UI layer). */
  splatter(count: number, big = false): void {
    if (!this.enabled || this.bloodBudget < 1) return;
    const n = Math.min(count, Math.floor(this.bloodBudget));
    this.bloodBudget -= n;
    ui.emit('screenBlood', { count: n, big });
  }

  update(real: number): void {
    this.bloodBudget = Math.min(8, this.bloodBudget + real * 2.5);
    if (this.hitStop > 0) this.hitStop -= real;
    this.punch = Math.max(0, this.punch - real * 3.2);
    if (this.barrel) {
      this.barrel.active = this.punch > 0.01;
      this.barrel.amount = 1 + this.punch * 0.16;
    }
    if (this.cm) {
      this.cm.active = this.flashT > 0;
      this.cm.reset();
      if (this.flashT > 0) {
        this.flashT -= real;
        const k = Math.min(1, this.flashT * 8);
        if (this.flashKind === 'white') this.cm.brightness(1 + 0.6 * k);
        else if (this.flashKind === 'red') {
          this.cm.saturate(-0.3 * k);
          this.cm.multiply([1 + 0.6 * k, 0, 0, 0, 0, 0, 1 - 0.3 * k, 0, 0, 0, 0, 0, 1 - 0.3 * k, 0, 0, 0, 0, 0, 1, 0], true);
        } else if (this.flashKind === 'gold') {
          this.cm.brightness(1 + 0.3 * k);
          this.cm.saturate(0.5 * k, true);
        } else this.cm.saturate(-1, true);
      }
    }
  }
}
