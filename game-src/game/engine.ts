// Motor de Reino de las Sombras: reglas de la partida por turnos, las
// mismas del juego anterior para sus 40 cartas exactas (tablero de 5,
// mano de 8, mazo de 45). Las funciones mutan el estado que reciben; la
// interfaz clona antes de aplicar cada acción (eso permite también
// retirar la carta jugada).

import { CARD_BY_ID, DECK_LIST, type Keyword } from "./cards";

export type Side = "player" | "enemy";
export const otherSide = (s: Side): Side => (s === "player" ? "enemy" : "player");

export interface Minion {
  uid: number;
  cardId: string;
  atk: number;
  hp: number;
  maxHp: number;
  keywords: Keyword[];
  shieldUp: boolean;
  stealthUp: boolean;
  /** Congelado: perderá su próximo turno. */
  frozen: boolean;
  /** Está perdiendo este turno por la congelación. */
  thawed: boolean;
  /** Recién jugado: duerme (💤) salvo que tenga Rapidez. */
  justPlayed: boolean;
  attacksLeft: number;
}

export interface SideState {
  heroHp: number;
  deck: string[];
  hand: string[];
  board: Minion[];
  mana: number;
  maxMana: number;
  fatigue: number;
}

export interface GameState {
  turn: number;
  active: Side;
  player: SideState;
  enemy: SideState;
  winner: Side | "draw" | null;
  nextUid: number;
}

export type GameEvent =
  | { type: "summon"; side: Side; uid: number; cardId: string }
  | { type: "damage"; uid: number; amount: number }
  | { type: "heal"; uid: number; amount: number }
  | { type: "heroDamage"; side: Side; amount: number }
  | { type: "heroHeal"; side: Side; amount: number }
  | { type: "death"; uid: number; cardId: string }
  | { type: "shieldBreak"; uid: number }
  | { type: "freeze"; uid: number }
  | { type: "message"; text: string };

export type Target = { kind: "hero" } | { kind: "minion"; uid: number };

export const HERO_MAX_HP = 30;
/** Maná con el que empieza cada uno en su primer turno. */
export const START_MANA = 2;
export const BOARD_LIMIT = 5;
export const HAND_LIMIT = 8;

const rand = (n: number) => Math.floor(Math.random() * n);

function shuffled(ids: string[]): string[] {
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    const tmp = a[i] as string;
    a[i] = a[j] as string;
    a[j] = tmp;
  }
  return a;
}

function freshSide(): SideState {
  return {
    heroHp: HERO_MAX_HP,
    deck: shuffled(DECK_LIST),
    hand: [],
    board: [],
    mana: START_MANA,
    maxMana: START_MANA,
    fatigue: 0,
  };
}

export function newGame(): GameState {
  const state: GameState = {
    turn: 1,
    active: "player",
    player: freshSide(),
    enemy: freshSide(),
    winner: null,
    nextUid: 1,
  };
  // 3 cartas para cada uno y empiezas tú robando la cuarta. Los dos
  // empezáis con 2 de maná (START_MANA, en freshSide).
  for (let i = 0; i < 3; i++) {
    state.player.hand.push(state.player.deck.pop() as string);
    state.enemy.hand.push(state.enemy.deck.pop() as string);
  }
  state.player.hand.push(state.player.deck.pop() as string);
  return state;
}

export const cloneState = (s: GameState): GameState => structuredClone(s);

export function minionName(m: Minion): string {
  return CARD_BY_ID[m.cardId]?.name ?? m.cardId;
}

/** Ataque actual del monstruo (la Banshee lo rebaja de forma permanente). */
export function effAtk(_state: GameState, _side: Side, m: Minion): number {
  return Math.max(0, m.atk);
}

export function canAttack(state: GameState, side: Side, m: Minion): boolean {
  return (
    state.active === side &&
    !state.winner &&
    m.hp > 0 &&
    m.attacksLeft > 0 &&
    effAtk(state, side, m) > 0
  );
}

/** Objetivos legales para atacar: Provocar obliga, Sigilo protege. */
export function legalTargets(state: GameState, side: Side): Target[] {
  const foe = state[otherSide(side)];
  const visible = foe.board.filter((m) => m.hp > 0 && !m.stealthUp);
  const taunts = visible.filter((m) => m.keywords.includes("provocar"));
  if (taunts.length > 0) return taunts.map((m) => ({ kind: "minion", uid: m.uid }));
  return [
    ...visible.map((m) => ({ kind: "minion" as const, uid: m.uid })),
    { kind: "hero" as const },
  ];
}

export function findMinion(
  state: GameState,
  uid: number,
): { side: Side; minion: Minion } | null {
  for (const side of ["player", "enemy"] as Side[]) {
    const minion = state[side].board.find((m) => m.uid === uid);
    if (minion) return { side, minion };
  }
  return null;
}

function checkWinner(state: GameState) {
  const p = state.player.heroHp <= 0;
  const e = state.enemy.heroHp <= 0;
  if (p && e) state.winner = "draw";
  else if (e) state.winner = "player";
  else if (p) state.winner = "enemy";
}

export function damageHero(state: GameState, side: Side, amount: number, events: GameEvent[]) {
  if (amount <= 0) return;
  state[side].heroHp -= amount;
  events.push({ type: "heroDamage", side, amount });
}

export function healHero(state: GameState, side: Side, amount: number, events: GameEvent[]) {
  const healed = Math.min(amount, HERO_MAX_HP - state[side].heroHp);
  if (healed <= 0) return;
  state[side].heroHp += healed;
  events.push({ type: "heroHeal", side, amount: healed });
}

export function drawCard(state: GameState, side: Side, events: GameEvent[]) {
  const s = state[side];
  const cardId = s.deck.pop();
  if (cardId === undefined) {
    s.fatigue += 1;
    events.push({
      type: "message",
      text:
        side === "player"
          ? `¡La niebla te devora! ${s.fatigue} de daño por mazo vacío.`
          : `¡La niebla devora al Señor de las Sombras! ${s.fatigue} de daño por mazo vacío.`,
    });
    damageHero(state, side, s.fatigue, events);
    return;
  }
  if (s.hand.length >= HAND_LIMIT) {
    events.push({
      type: "message",
      text: `${side === "player" ? "Tu mano está llena" : "La mano rival está llena"}: ${CARD_BY_ID[cardId]?.name ?? "una carta"} se pierde en la niebla.`,
    });
    return;
  }
  s.hand.push(cardId);
}

export function summon(
  state: GameState,
  side: Side,
  cardId: string,
  events: GameEvent[],
): Minion | null {
  const s = state[side];
  const def = CARD_BY_ID[cardId];
  if (!def || s.board.length >= BOARD_LIMIT) return null;
  const rapidez = def.keywords.includes("rapidez");
  const minion: Minion = {
    uid: state.nextUid++,
    cardId,
    atk: def.atk,
    hp: def.hp,
    maxHp: def.hp,
    keywords: [...def.keywords],
    shieldUp: def.keywords.includes("escudo"),
    stealthUp: def.keywords.includes("sigilo"),
    frozen: false,
    thawed: false,
    justPlayed: true,
    attacksLeft: rapidez ? (def.keywords.includes("furia") ? 2 : 1) : 0,
  };
  s.board.push(minion);
  events.push({ type: "summon", side, uid: minion.uid, cardId });
  return minion;
}

/**
 * Daña a un monstruo respetando Escudo y Piel de piedra.
 * Devuelve el daño real aplicado (el que cuenta para Robo de vida).
 */
export function damageMinion(
  state: GameState,
  _ownerSide: Side,
  m: Minion,
  amount: number,
  events: GameEvent[],
  poison = false,
): number {
  void state;
  if (amount <= 0 || m.hp <= 0) return 0;
  if (m.shieldUp) {
    m.shieldUp = false;
    events.push({ type: "shieldBreak", uid: m.uid });
    events.push({ type: "message", text: `¡El escudo de ${minionName(m)} absorbe el daño!` });
    return 0;
  }
  let dealt = amount;
  if (m.keywords.includes("piel")) {
    dealt = Math.max(0, amount - 1);
    if (dealt <= 0) {
      events.push({ type: "message", text: `La piel de piedra de ${minionName(m)} absorbe el golpe.` });
      return 0;
    }
  }
  m.hp -= dealt;
  events.push({ type: "damage", uid: m.uid, amount: dealt });
  if (poison && m.hp > 0) {
    m.hp = 0;
    events.push({ type: "message", text: `El veneno destruye a ${minionName(m)}.` });
  }
  return dealt;
}

function healMinion(m: Minion, amount: number, events: GameEvent[]): number {
  const healed = Math.min(amount, m.maxHp - m.hp);
  if (healed <= 0) return 0;
  m.hp += healed;
  events.push({ type: "heal", uid: m.uid, amount: healed });
  return healed;
}

function deathrattle(state: GameState, side: Side, m: Minion, events: GameEvent[]) {
  const foe = otherSide(side);
  const death = CARD_BY_ID[m.cardId]?.death;
  switch (death) {
    case "summonSkeleton": {
      const tok = summon(state, side, "esqueleto", events);
      if (tok)
        events.push({ type: "message", text: `De la tumba de ${minionName(m)} surge un Esqueleto 1/1.` });
      break;
    }
    case "summonSerpiente": {
      const tok = summon(state, side, "serpiente", events);
      if (tok)
        events.push({
          type: "message",
          text: `Una cabeza de ${minionName(m)} sobrevive: surge una Serpiente 1/1.`,
        });
      break;
    }
    case "explode2":
      events.push({
        type: "message",
        text: `¡${minionName(m)} estalla al morir: 2 de daño a los monstruos enemigos!`,
      });
      for (const x of [...state[foe].board]) damageMinion(state, foe, x, 2, events);
      break;
    case "draw1":
      drawCard(state, side, events);
      events.push({
        type: "message",
        text: `${minionName(m)} concede una carta ${side === "player" ? "a tu mano" : "al rival"} al morir.`,
      });
      break;
    default:
      break;
  }
}

/** Retira los monstruos muertos y resuelve sus efectos al morir en cadena. */
export function resolveDeaths(state: GameState, events: GameEvent[]) {
  for (;;) {
    const dead: { side: Side; minion: Minion }[] = [];
    for (const side of ["player", "enemy"] as Side[]) {
      for (const m of state[side].board) if (m.hp <= 0) dead.push({ side, minion: m });
    }
    if (dead.length === 0) break;
    dead.sort((a, b) => a.minion.uid - b.minion.uid);
    for (const { side, minion } of dead) {
      const board = state[side].board;
      const idx = board.findIndex((m) => m.uid === minion.uid);
      if (idx === -1) continue;
      board.splice(idx, 1);
      events.push({ type: "death", uid: minion.uid, cardId: minion.cardId });
      deathrattle(state, side, minion, events);
    }
  }
  checkWinner(state);
}

function battlecry(state: GameState, side: Side, m: Minion, events: GameEvent[]) {
  const foe = otherSide(side);
  const foeBoard = () => state[foe].board.filter((x) => x.hp > 0);
  const cry = CARD_BY_ID[m.cardId]?.cry;

  switch (cry) {
    case "summonZombie": {
      const tok = summon(state, side, "zombi-token", events);
      if (tok)
        events.push({ type: "message", text: `${minionName(m)} arrastra a otro Zombie desde la tumba.` });
      break;
    }
    case "summonSkeleton": {
      const tok = summon(state, side, "esqueleto", events);
      if (tok)
        events.push({ type: "message", text: `${minionName(m)} levanta un Esqueleto 1/1 de su tumba.` });
      break;
    }
    case "draw1":
      drawCard(state, side, events);
      events.push({
        type: "message",
        text: `${minionName(m)} revela un secreto: ${side === "player" ? "robas" : "el rival roba"} una carta.`,
      });
      break;
    case "healMostDamaged3": {
      // Dama de Blanco: cura 3 en cascada. Primero al aliado más dañado
      // (al que más vida le falta, sin contarse a ella); si sobra, el
      // resto pasa al siguiente más dañado, y si ninguno puede, a ella
      // misma, sin pasar nunca de su vida máxima.
      let remaining = 3;
      const healedParts: string[] = [];
      const candidates = state[side].board
        .filter((x) => x.uid !== m.uid && x.hp > 0 && x.hp < x.maxHp)
        .sort((a, b) => b.maxHp - b.hp - (a.maxHp - a.hp) || a.hp - b.hp);
      for (const ally of candidates) {
        if (remaining <= 0) break;
        const healed = healMinion(ally, remaining, events);
        if (healed > 0) {
          remaining -= healed;
          healedParts.push(`${minionName(ally)} (+${healed})`);
        }
      }
      if (remaining > 0 && m.hp > 0 && m.hp < m.maxHp) {
        const healed = healMinion(m, remaining, events);
        if (healed > 0) {
          remaining -= healed;
          healedParts.push(`${minionName(m)} (+${healed})`);
        }
      }
      if (healedParts.length > 0) {
        events.push({
          type: "message",
          text:
            `${minionName(m)} cura a ${healedParts.join(" y a ")}.` +
            (remaining > 0 ? " El sobrante iría para ella, pero ya está a plena vida." : ""),
        });
      } else {
        events.push({
          type: "message",
          text: `${minionName(m)} busca a quién curar, pero ningún aliado está dañado y ella ya está a plena vida.`,
        });
      }
      break;
    }
    case "dmgHero3":
      events.push({ type: "message", text: `¡${minionName(m)} hiere al héroe rival por 3!` });
      damageHero(state, foe, 3, events);
      break;
    case "gainMana":
      state[side].mana = Math.min(10, state[side].mana + 1);
      events.push({
        type: "message",
        text: `${minionName(m)} concede 1 de maná extra ${side === "player" ? "a ti" : "al rival"} este turno.`,
      });
      break;
    case "freezeStrongest": {
      const target = [...foeBoard()].sort((a, b) => b.atk - a.atk || b.hp - a.hp)[0];
      if (target) {
        target.frozen = true;
        events.push({ type: "freeze", uid: target.uid });
        events.push({
          type: "message",
          text: `¡${minionName(m)} congela a ${minionName(target)}! No podrá atacar en su próximo turno.`,
        });
      } else {
        events.push({
          type: "message",
          text: `${minionName(m)} silba entre la niebla, pero no hay monstruos enemigos que congelar.`,
        });
      }
      break;
    }
    case "weakenAll2":
      if (foeBoard().length > 0) {
        events.push({
          type: "message",
          text: `¡${minionName(m)} debilita a los monstruos enemigos: -2 de ataque!`,
        });
        for (const x of foeBoard()) {
          x.atk = Math.max(0, x.atk - 2);
          if (x.atk === 0) x.attacksLeft = 0;
        }
      } else {
        events.push({
          type: "message",
          text: `${minionName(m)} grita en la niebla, pero no hay monstruos enemigos que debilitar.`,
        });
      }
      break;
    case "destroyWeakest": {
      const target = [...foeBoard()].sort((a, b) => a.hp - b.hp || a.atk - b.atk)[0];
      if (target) {
        target.hp = 0;
        events.push({ type: "message", text: `¡${minionName(m)} devora a ${minionName(target)}!` });
      } else {
        events.push({
          type: "message",
          text: `${minionName(m)} busca presa, pero el tablero enemigo está vacío.`,
        });
      }
      break;
    }
    case "dmgAll1":
    case "dmgAll2": {
      const amount = cry === "dmgAll1" ? 1 : 2;
      events.push({
        type: "message",
        text: `¡${minionName(m)} desata su poder: ${amount} de daño a los monstruos enemigos!`,
      });
      for (const x of [...foeBoard()]) damageMinion(state, foe, x, amount, events);
      break;
    }
    default:
      break;
  }
}

export function playCard(
  state: GameState,
  side: Side,
  handIndex: number,
  events: GameEvent[],
): boolean {
  const s = state[side];
  const cardId = s.hand[handIndex];
  if (cardId === undefined || state.winner || state.active !== side) return false;
  const def = CARD_BY_ID[cardId];
  if (!def || def.cost > s.mana || s.board.length >= BOARD_LIMIT) return false;
  s.mana -= def.cost;
  s.hand.splice(handIndex, 1);
  const minion = summon(state, side, cardId, events);
  if (!minion) return false;
  battlecry(state, side, minion, events);
  resolveDeaths(state, events);
  return true;
}

export function attack(
  state: GameState,
  side: Side,
  attackerUid: number,
  target: Target,
  events: GameEvent[],
): boolean {
  const foe = otherSide(side);
  const attacker = state[side].board.find((m) => m.uid === attackerUid);
  if (!attacker || !canAttack(state, side, attacker)) return false;
  const legal = legalTargets(state, side);
  const isLegal = legal.some((t) =>
    t.kind === "hero" ? target.kind === "hero" : target.kind === "minion" && t.uid === target.uid,
  );
  if (!isLegal) return false;

  attacker.attacksLeft -= 1;
  attacker.stealthUp = false;
  const atkValue = effAtk(state, side, attacker);

  if (target.kind === "hero") {
    damageHero(state, foe, atkValue, events);
    if (attacker.keywords.includes("robo-vida")) healHero(state, side, atkValue, events);
    checkWinner(state);
    return true;
  }

  const defender = state[foe].board.find((m) => m.uid === target.uid);
  if (!defender) return false;
  const defValue = effAtk(state, foe, defender);

  const dealtToDefender = damageMinion(
    state,
    foe,
    defender,
    atkValue,
    events,
    attacker.keywords.includes("veneno"),
  );
  const dealtToAttacker = damageMinion(
    state,
    side,
    attacker,
    defValue,
    events,
    defender.keywords.includes("veneno"),
  );
  // Castigo de Lucifer: 2 de daño extra a quien le ataca, si sigue vivo.
  if (defender.keywords.includes("castigo") && attacker.hp > 0) {
    const castigo = damageMinion(state, side, attacker, 2, events);
    if (castigo > 0)
      events.push({
        type: "message",
        text: `¡El castigo de ${minionName(defender)} devuelve ${castigo} de daño a ${minionName(attacker)}!`,
      });
  }
  // Congelar de la Sirena Maldita: si el defensor sobrevive, pierde su turno.
  if (attacker.keywords.includes("congelar") && defender.hp > 0) {
    defender.frozen = true;
    events.push({ type: "freeze", uid: defender.uid });
    events.push({
      type: "message",
      text: `¡${minionName(attacker)} congela a ${minionName(defender)}! No atacará en su próximo turno.`,
    });
  }
  if (attacker.keywords.includes("robo-vida") && dealtToDefender > 0)
    healHero(state, side, dealtToDefender, events);
  if (defender.keywords.includes("robo-vida") && dealtToAttacker > 0)
    healHero(state, foe, dealtToAttacker, events);
  resolveDeaths(state, events);
  return true;
}

export function startTurn(state: GameState, side: Side, events: GameEvent[]) {
  state.active = side;
  if (side === "player") state.turn += 1;
  const s = state[side];
  // El primer turno del rival no suma cristal: también empieza con los
  // 2 de maná iniciales, igual que tú. Desde ahí, +1 en cada turno suyo.
  const enemyFirstTurn = side === "enemy" && state.turn === 1;
  if (!enemyFirstTurn) s.maxMana = Math.min(10, s.maxMana + 1);
  s.mana = s.maxMana;
  for (const m of s.board) {
    m.justPlayed = false;
    // Regeneración del Hombre Lobo: recupera 2 de vida al empezar el turno.
    if (m.keywords.includes("regeneracion") && m.hp > 0 && m.hp < m.maxHp) {
      healMinion(m, 2, events);
    }
    if (m.frozen) {
      m.frozen = false;
      m.thawed = true;
      m.attacksLeft = 0;
    } else {
      m.thawed = false;
      m.attacksLeft = m.atk > 0 ? (m.keywords.includes("furia") ? 2 : 1) : 0;
    }
  }
  drawCard(state, side, events);
  resolveDeaths(state, events);
}

export function endTurn(_state: GameState, _side: Side) {
  // La congelación se resuelve al empezar el turno de su dueño.
}
