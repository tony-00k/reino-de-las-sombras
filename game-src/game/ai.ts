// El Señor de las Sombras: cómo juega la máquina según la dificultad.
// Todos empiezan con 30 de vida; lo único que cambia es lo bien que juega.
// Cuanto menor es la dificultad, más despistes: juega cartas al azar,
// ataca a quien no debe o directamente ni ataca. Incluso en Difícil
// se despista de vez en cuando.

import { CARD_BY_ID } from "./cards";
import {
  BOARD_LIMIT,
  canAttack,
  effAtk,
  legalTargets,
  type GameState,
  type Minion,
  type Target,
} from "./engine";

export type Difficulty = "facil" | "medio" | "dificil";

export type AiAction =
  | { type: "play"; handIndex: number }
  | { type: "attack"; uid: number; target: Target }
  | { type: "end" };

interface Tuning {
  /** Probabilidad de no jugar carta pudiendo. */
  skipPlay: number;
  /** Probabilidad de jugar una carta al azar en vez de la mejor. */
  randomPlay: number;
  /** Probabilidad de que un monstruo ni ataque. */
  skipAttack: number;
  /** Probabilidad de atacar a un objetivo al azar. */
  randomTarget: number;
}

const TUNING: Record<Difficulty, Tuning> = {
  facil: { skipPlay: 0.38, randomPlay: 0.75, skipAttack: 0.45, randomTarget: 0.65 },
  medio: { skipPlay: 0.14, randomPlay: 0.3, skipAttack: 0.16, randomTarget: 0.28 },
  dificil: { skipPlay: 0.04, randomPlay: 0.1, skipAttack: 0.03, randomTarget: 0.1 },
};

const roll = (p: number) => Math.random() < p;
const pickRandom = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)] as T;

export class AiController {
  private phase: "play" | "attack" = "play";
  private skippedAttackers = new Set<number>();
  private loops = 0;

  constructor(private difficulty: Difficulty) {}

  decide(state: GameState): AiAction {
    const tuning = TUNING[this.difficulty];
    if (state.winner) return { type: "end" };

    for (;;) {
      if (this.phase === "play") {
        const action = this.decidePlay(state, tuning);
        if (action) return action;
        this.phase = "attack";
        continue;
      }
      const action = this.decideAttack(state, tuning);
      if (action) return action;
      // Tras atacar, si aún queda maná puede jugar otra carta (p. ej. con Rapidez).
      if (this.loops < 1) {
        this.loops += 1;
        this.phase = "play";
        continue;
      }
      return { type: "end" };
    }
  }

  private decidePlay(state: GameState, tuning: Tuning): AiAction | null {
    const me = state.enemy;
    if (me.board.length >= BOARD_LIMIT) return null;
    const affordable = me.hand
      .map((cardId, handIndex) => ({ cardId, handIndex, def: CARD_BY_ID[cardId] }))
      .filter((x) => x.def && x.def.cost <= me.mana);
    if (affordable.length === 0) return null;
    if (roll(tuning.skipPlay)) return null;

    if (roll(tuning.randomPlay)) {
      return { type: "play", handIndex: pickRandom(affordable).handIndex };
    }
    // La mejor: la de mayor coste (aprovecha el maná) y mejores números.
    const scored = affordable
      .map((x) => ({
        handIndex: x.handIndex,
        score: (x.def?.cost ?? 0) * 2 + (x.def?.atk ?? 0) + (x.def?.hp ?? 0),
      }))
      .sort((a, b) => b.score - a.score);
    const best = scored[0];
    return best ? { type: "play", handIndex: best.handIndex } : null;
  }

  private decideAttack(state: GameState, tuning: Tuning): AiAction | null {
    const me = state.enemy;
    const attackers = me.board.filter(
      (m) => canAttack(state, "enemy", m) && !this.skippedAttackers.has(m.uid),
    );
    if (attackers.length === 0) return null;

    // Ataca primero con el más fuerte.
    const attacker = [...attackers].sort(
      (a, b) => effAtk(state, "enemy", b) - effAtk(state, "enemy", a),
    )[0] as Minion;

    if (roll(tuning.skipAttack)) {
      this.skippedAttackers.add(attacker.uid);
      return this.decideAttack(state, tuning);
    }

    const targets = legalTargets(state, "enemy");
    if (targets.length === 0) return null;

    if (roll(tuning.randomTarget)) {
      return { type: "attack", uid: attacker.uid, target: pickRandom(targets) };
    }

    const atk = effAtk(state, "enemy", attacker);
    const heroTarget = targets.find((t) => t.kind === "hero");

    // Letal: si entre todos los que pueden atacar suma para matar, a la cara.
    const totalAtk = attackers.reduce((sum, m) => sum + effAtk(state, "enemy", m), 0);
    if (heroTarget && totalAtk >= state.player.heroHp) {
      return { type: "attack", uid: attacker.uid, target: heroTarget };
    }

    // Valora cada objetivo: ir a la cara vale su ataque; intercambiar vale
    // lo que quita menos lo que pierde si muere en el intercambio.
    let bestTarget: Target | null = null;
    let bestScore = -Infinity;
    for (const target of targets) {
      let score: number;
      if (target.kind === "hero") {
        score = atk * 1.05;
      } else {
        const defender = state.player.board.find((m) => m.uid === target.uid);
        if (!defender) continue;
        const defAtk = effAtk(state, "player", defender);
        const dealt = defender.keywords.includes("piel") ? Math.max(0, atk - 1) : atk;
        const kills =
          !defender.shieldUp &&
          dealt > 0 &&
          (attacker.keywords.includes("veneno") || dealt >= defender.hp);
        const taken = attacker.keywords.includes("piel") ? Math.max(0, defAtk - 1) : defAtk;
        const dies =
          !attacker.shieldUp &&
          taken > 0 &&
          (defender.keywords.includes("veneno") || taken >= attacker.hp);
        const defenderValue = defAtk + defender.hp;
        const attackerValue = atk + attacker.hp;
        if (kills && !dies) score = defenderValue + 2;
        else if (kills && dies) score = defenderValue - attackerValue * 0.75 + 1;
        else if (!kills && dies) score = -attackerValue;
        else score = atk * 0.4;
        // Quitarse de encima a un Provocar vale más.
        if (defender.keywords.includes("provocar") && kills) score += 1.5;
      }
      if (score > bestScore) {
        bestScore = score;
        bestTarget = target;
      }
    }
    if (!bestTarget) return null;
    // Si todo intercambio es ruinoso y no puede ir a la cara, a veces espera.
    if (bestScore < 0 && !heroTarget && roll(0.7)) {
      this.skippedAttackers.add(attacker.uid);
      return this.decideAttack(state, tuning);
    }
    return { type: "attack", uid: attacker.uid, target: bestTarget };
  }
}
