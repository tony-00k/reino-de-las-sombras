// Componentes visuales con la interfaz de antes: la carta con sus gemas
// (coste azul arriba a la izquierda, ataque dorado abajo a la izquierda,
// vida roja abajo a la derecha), el monstruo en el tablero con sus iconos
// de habilidad y la barra de héroe con retrato, mazo/mano, maná y vida.

import type { CSSProperties, KeyboardEvent } from "react";
import { CARD_BY_ID, KEYWORD_LABEL, type CardDef, type Keyword } from "./game/cards";
import { effAtk, type GameState, type Minion, type Side } from "./game/engine";

// ── Texto de carta: **palabra clave** se pinta en verde, como antes ─────────

export function CardText({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return (
    <span>
      {parts.map((part, i) => (i % 2 === 1 ? <b key={i}>{part}</b> : <span key={i}>{part}</span>))}
    </span>
  );
}

export const plainText = (text: string) => text.replace(/\*\*/g, "");

// ── Carta completa (mano, abanico del menú, colección, vista previa) ────────

export function CardFace({
  def,
  size,
  extraClass = "",
  interactive = false,
  onTap,
}: {
  def: CardDef;
  size: "small" | "mid" | "big";
  extraClass?: string;
  interactive?: boolean;
  onTap?: () => void;
}) {
  const onKey = (e: KeyboardEvent) => {
    if (interactive && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      onTap?.();
    }
  };
  return (
    <div
      className={`card ${size} ${def.rarity} ${extraClass}`.trim()}
      data-card={def.id}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive
          ? `Carta ${def.name}, coste ${def.cost}, ataque ${def.atk}, vida ${def.hp}. ${plainText(def.text)}`
          : undefined
      }
      onClick={interactive ? onTap : undefined}
      onKeyDown={interactive ? onKey : undefined}
    >
      <div className="gem cost">{def.cost}</div>
      <div className="art">
        <img
          src={def.art}
          alt={def.name}
          style={{ objectPosition: def.artPos ?? "center 22%" }}
          draggable={false}
        />
      </div>
      <div className="cname">{def.name}</div>
      <div className="ctext">
        <CardText text={def.text} />
      </div>
      <div className="gem atk">{def.atk}</div>
      <div className="gem hp">{def.hp}</div>
    </div>
  );
}

// ── Números flotantes de daño / curación ────────────────────────────────────

export interface Floater {
  id: number;
  target: number | "player-hero" | "enemy-hero";
  text: string;
  /** "", "heal", "ice" o "ice small", como en el juego anterior. */
  cls: string;
}

export function Floaters({
  floaters,
  target,
}: {
  floaters: Floater[];
  target: Floater["target"];
}) {
  return (
    <>
      {floaters
        .filter((f) => f.target === target)
        .map((f) => (
          <span key={f.id} className={`dmg-float ${f.cls}`.trim()}>
            {f.text}
          </span>
        ))}
    </>
  );
}

// ── Iconos de habilidad del monstruo (los de antes) ─────────────────────────

const KW_PATH: Record<Keyword, string> = {
  rapidez: "M13 2 4 14h6l-1 8 9-12h-6z",
  provocar: "M12 2l8 3v6c0 5-3.5 9.3-8 11-4.5-1.7-8-6-8-11V5z",
  escudo:
    "M12 2a7 7 0 0 1 7 7c0 5-3 8-7 13C8 17 5 14 5 9a7 7 0 0 1 7-7zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  veneno: "M12 2s6 7.2 6 12a6 6 0 1 1-12 0c0-4.8 6-12 6-12z",
  "robo-vida":
    "M12 21s-8-4.9-8-11a4.6 4.6 0 0 1 8-3.1A4.6 4.6 0 0 1 20 10c0 6.1-8 11-8 11z",
  furia: "M5 3l3.5 18L4.6 19 3.4 5zM11.5 2L15 21l-3.9-2L10 4zM18 3l2.6 16-3.9-2L17 5z",
  sigilo: "M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z",
  congelar:
    "M11 2h2v20h-2zM3.6 6.4l1.7-1 15.1 12.2-1.7 1zM20.4 6.4L5.3 18.6l-1.7-1L18.7 5.4z",
  piel: "M12 2l8.5 5v10L12 22l-8.5-5V7z",
  regeneracion:
    "M20 3.5C11 3.5 4.8 9.6 4.8 18.6c0 .8.6 1.4 1.4 1.4C15.2 20 20 14 20 3.5z",
  castigo:
    "M12 2s1.2 4.2-1.8 7.2C8.4 11 7 12.6 7 14.8A5.2 5.2 0 0 0 12.3 20 5.2 5.2 0 0 0 17.5 14.8c0-2-1-3.8-2.2-5.5-.5 1-1.2 1.8-2.3 2.3C14.3 8 13.6 4.6 12 2z",
};

// ── Monstruo en el tablero ──────────────────────────────────────────────────

export function MinionTile({
  state,
  side,
  minion,
  ready,
  selected,
  targetable,
  pop,
  lungeStyle,
  floaters,
  onTap,
}: {
  state: GameState;
  side: Side;
  minion: Minion;
  ready: boolean;
  selected: boolean;
  targetable: boolean;
  pop: boolean;
  lungeStyle?: CSSProperties;
  floaters: Floater[];
  onTap: () => void;
}) {
  const def = CARD_BY_ID[minion.cardId] as CardDef;
  const atk = effAtk(state, side, minion);
  const canAttackNow = minion.attacksLeft > 0 && atk > 0;
  const cls = [
    "minion",
    def.rarity,
    minion.keywords.includes("provocar") ? "provoking" : "",
    ready ? "ready" : "",
    selected ? "selected" : "",
    targetable ? "targetable" : "",
    (minion.justPlayed && !canAttackNow) || minion.thawed ? "sleeping" : "",
    minion.stealthUp ? "stealth" : "",
    minion.frozen || minion.thawed ? "frozen" : "",
    pop ? "pop" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const shown = minion.keywords.filter(
    (k) => (k !== "escudo" || minion.shieldUp) && (k !== "sigilo" || minion.stealthUp),
  );
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onTap();
    }
  };
  return (
    <div
      className={cls}
      data-uid={minion.uid}
      data-side={side}
      role="button"
      tabIndex={0}
      aria-label={`${def.name}, ataque ${atk}, vida ${minion.hp}`}
      style={lungeStyle}
      onClick={onTap}
      onKeyDown={onKey}
    >
      <img
        src={def.art}
        alt={def.name}
        style={{ objectPosition: def.artPos ?? "center 20%" }}
        draggable={false}
      />
      {shown.length > 0 && (
        <div className="kws">
          {shown.map((k) => (
            <span key={k} title={KEYWORD_LABEL[k]}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={KW_PATH[k]} />
              </svg>
            </span>
          ))}
        </div>
      )}
      {minion.frozen || minion.thawed ? (
        <div className="zzz">❄️</div>
      ) : minion.justPlayed && !canAttackNow ? (
        <div className="zzz">💤</div>
      ) : null}
      <div className="mname">{def.name}</div>
      <div className="gem atk">{atk}</div>
      <div className={`gem hp${minion.hp < minion.maxHp ? " hurt" : ""}`}>{minion.hp}</div>
      <Floaters floaters={floaters} target={minion.uid} />
    </div>
  );
}

// ── Barra de héroe ──────────────────────────────────────────────────────────

export function HeroBar({
  id,
  enemy = false,
  name,
  portraitSrc,
  hp,
  deckCount,
  handCount,
  mana,
  maxMana,
  targetable = false,
  floaters,
  floaterTarget,
  onTap,
}: {
  id?: string;
  enemy?: boolean;
  name: string;
  portraitSrc: string;
  hp: number;
  deckCount: number;
  handCount: number;
  mana: number;
  maxMana: number;
  targetable?: boolean;
  floaters: Floater[];
  floaterTarget: Floater["target"];
  onTap?: () => void;
}) {
  const pips = maxMana > 0 ? Array.from({ length: maxMana }, (_, i) => i < mana) : [false];
  const onKey = (e: KeyboardEvent) => {
    if (onTap && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      onTap();
    }
  };
  return (
    <div
      id={id}
      className={`hero-bar${enemy ? " enemy" : ""}${targetable ? " targetable" : ""}`}
      role={onTap ? "button" : undefined}
      tabIndex={onTap ? 0 : undefined}
      aria-label={onTap ? `Héroe enemigo, ${name}` : undefined}
      onClick={onTap}
      onKeyDown={onKey}
    >
      <img className="portrait" src={portraitSrc} alt={name} draggable={false} />
      <div className="hero-info">
        <div className="hero-name">{name}</div>
        <div className="hero-sub">
          <span>🃏 Mazo: {deckCount}</span>
          <span>✋ Mano: {handCount}</span>
        </div>
        <div className="mana">
          {pips.map((on, i) => (
            <span key={i} className={`pip${on ? " on" : ""}`} />
          ))}
          <span className="mana-num">
            {mana}/{maxMana}
          </span>
        </div>
      </div>
      {enemy && (
        <div className="backs">
          {Array.from({ length: Math.min(handCount, 8) }, (_, i) => (
            <div key={i} className="back" />
          ))}
        </div>
      )}
      <div className="hero-hp">{hp}</div>
      <Floaters floaters={floaters} target={floaterTarget} />
    </div>
  );
}
