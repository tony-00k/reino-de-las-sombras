// Catálogo de Reino de las Sombras: las 40 cartas exactas del juego
// anterior («Juego de cartas sobrenatural»), con sus nombres, costes,
// ataque, vida, rareza, habilidades, descripciones e ilustraciones
// originales. El mazo lleva 45 cartas: las 40 leyendas con copia extra
// de 5 cartas baratas, como antes.

import anubis from "../assets/cards/anubis.jpg";
import banshee from "../assets/cards/banshee.jpg";
import basilisco from "../assets/cards/basilisco.jpg";
import bruja from "../assets/cards/bruja.jpg";
import carmilla from "../assets/cards/carmilla.jpg";
import chupacabras from "../assets/cards/chupacabras.jpg";
import coco from "../assets/cards/coco.jpg";
import cthulhu from "../assets/cards/cthulhu.jpg";
import damaBlanco from "../assets/cards/dama-blanco.jpg";
import demonio from "../assets/cards/demonio.jpg";
import dracula from "../assets/cards/dracula.jpg";
import dragonEspectral from "../assets/cards/dragon-espectral.jpg";
import duende from "../assets/cards/duende.jpg";
import esqueletoGuerrero from "../assets/cards/esqueleto-guerrero.jpg";
import fantasma from "../assets/cards/fantasma.jpg";
import fenrir from "../assets/cards/fenrir.jpg";
import frankenstein from "../assets/cards/frankenstein.jpg";
import gargola from "../assets/cards/gargola.jpg";
import golem from "../assets/cards/golem.jpg";
import hidra from "../assets/cards/hidra.jpg";
import hombreDelSaco from "../assets/cards/hombre-del-saco.jpg";
import hombreLobo from "../assets/cards/hombre-lobo.jpg";
import jinete from "../assets/cards/jinete.jpg";
import kraken from "../assets/cards/kraken.jpg";
import krampus from "../assets/cards/krampus.jpg";
import llorona from "../assets/cards/llorona.jpg";
import lucifer from "../assets/cards/lucifer.jpg";
import medusa from "../assets/cards/medusa.jpg";
import minotauro from "../assets/cards/minotauro.jpg";
import momia from "../assets/cards/momia.jpg";
import murcielago from "../assets/cards/murcielago.jpg";
import nigromante from "../assets/cards/nigromante.jpg";
import perroNegro from "../assets/cards/perro-negro.jpg";
import peste from "../assets/cards/peste.jpg";
import quimera from "../assets/cards/quimera.jpg";
import santaMuerte from "../assets/cards/santa-muerte.jpg";
import silbon from "../assets/cards/silbon.jpg";
import sirena from "../assets/cards/sirena.jpg";
import viudaNegra from "../assets/cards/viuda-negra.jpg";
import zombi from "../assets/cards/zombi.jpg";

// Artes de avatares de la versión intermedia: solo para que una foto de
// perfil ya guardada con una de esas leyendas se siga viendo igual.
import caballeroNegro from "../assets/cards/caballero-negro.jpg";
import dragonHuesos from "../assets/cards/dragon-huesos.jpg";
import fenix from "../assets/cards/fenix.jpg";
import manticora from "../assets/cards/manticora.jpg";
import muerte from "../assets/cards/muerte.jpg";
import reyCalabaza from "../assets/cards/rey-calabaza.jpg";

export type Rarity = "comun" | "rara" | "epica" | "legendaria";
export type Keyword =
  | "rapidez"
  | "provocar"
  | "escudo"
  | "veneno"
  | "robo-vida"
  | "furia"
  | "sigilo"
  | "congelar"
  | "piel"
  | "regeneracion"
  | "castigo";

export const KEYWORD_LABEL: Record<Keyword, string> = {
  rapidez: "Rapidez",
  provocar: "Provocar",
  escudo: "Escudo",
  veneno: "Veneno",
  "robo-vida": "Robo de vida",
  furia: "Furia",
  sigilo: "Sigilo",
  congelar: "Congelar",
  piel: "Piel de piedra",
  regeneracion: "Regeneración",
  castigo: "Castigo",
};

/** Efecto al entrar en juego («grito de batalla» de antes). */
export type Cry =
  | "summonZombie"
  | "draw1"
  | "dmgAll1"
  | "weakenAll2"
  | "dmgHero3"
  | "gainMana"
  | "freezeStrongest"
  | "summonSkeleton"
  | "healMostDamaged3"
  | "destroyWeakest"
  | "dmgAll2";

/** Efecto al morir («último aliento» de antes). */
export type Death = "summonSkeleton" | "summonSerpiente" | "explode2" | "draw1";

export interface CardDef {
  id: string;
  name: string;
  cost: number;
  atk: number;
  hp: number;
  rarity: Rarity;
  keywords: Keyword[];
  cry?: Cry;
  death?: Death;
  /** Descripción visible en la carta. **palabra** se pinta en verde. */
  text: string;
  art: string;
  /** Encuadre de la ilustración, como en el juego anterior. */
  artPos?: string;
}

export const CARDS: CardDef[] = [
  {
    id: "esqueleto-guerrero", name: "Esqueleto Guerrero", cost: 1, atk: 2, hp: 1,
    rarity: "comun", keywords: ["rapidez"], art: esqueletoGuerrero,
    text: "**Rapidez:** puede atacar el turno en que entra.",
  },
  {
    id: "zombi", name: "Zombie", cost: 2, atk: 2, hp: 2,
    rarity: "comun", keywords: [], cry: "summonZombie", art: zombi,
    text: "**Al entrar:** invoca un Zombie 1/1.",
  },
  {
    id: "fantasma", name: "Fantasma", cost: 2, atk: 2, hp: 3,
    rarity: "rara", keywords: ["escudo"], art: fantasma,
    text: "**Escudo:** ignora el primer daño que reciba.",
  },
  {
    id: "chupacabras", name: "El Chupacabras", cost: 2, atk: 3, hp: 2,
    rarity: "rara", keywords: ["robo-vida"], art: chupacabras, artPos: "center 72%",
    text: "**Robo de vida:** el daño que hace cura a tu héroe.",
  },
  {
    id: "bruja", name: "Bruja del Bosque", cost: 3, atk: 3, hp: 3,
    rarity: "rara", keywords: [], cry: "draw1", art: bruja,
    text: "**Al entrar:** robas una carta.",
  },
  {
    id: "momia", name: "Momia Ancestral", cost: 3, atk: 2, hp: 5,
    rarity: "rara", keywords: ["provocar"], death: "summonSkeleton", art: momia,
    text: "**Provocar:** deben atacarle primero. **Al morir:** invoca un Esqueleto 1/1.",
  },
  {
    id: "coco", name: "El Coco", cost: 3, atk: 3, hp: 2,
    rarity: "epica", keywords: ["sigilo"], art: coco,
    text: "**Sigilo:** no puede ser atacado hasta que ataque.",
  },
  {
    id: "hombre-lobo", name: "Hombre Lobo", cost: 4, atk: 4, hp: 4,
    rarity: "rara", keywords: ["regeneracion"], art: hombreLobo,
    text: "**Regeneración:** al principio de tu turno recupera 2 de vida.",
  },
  {
    id: "peste", name: "Doctor de la Peste", cost: 4, atk: 3, hp: 5,
    rarity: "epica", keywords: [], cry: "dmgAll1", art: peste,
    text: "**Al entrar:** hace 1 de daño a todos los monstruos enemigos.",
  },
  {
    id: "medusa", name: "Medusa", cost: 4, atk: 3, hp: 4,
    rarity: "epica", keywords: ["veneno"], art: medusa,
    text: "**Veneno:** destruye a cualquier monstruo al que dañe.",
  },
  {
    id: "banshee", name: "Banshee", cost: 5, atk: 4, hp: 3,
    rarity: "epica", keywords: [], cry: "weakenAll2", art: banshee,
    text: "**Al entrar:** todos los monstruos enemigos pierden 2 de ataque.",
  },
  {
    id: "frankenstein", name: "Monstruo de Frankenstein", cost: 5, atk: 5, hp: 7,
    rarity: "rara", keywords: ["provocar"], art: frankenstein,
    text: "**Provocar:** los enemigos deben atacarle a él primero.",
  },
  {
    id: "llorona", name: "La Llorona", cost: 5, atk: 5, hp: 4,
    rarity: "legendaria", keywords: [], cry: "dmgHero3", art: llorona,
    text: "**Al entrar:** hace 3 de daño al héroe enemigo.",
  },
  {
    id: "krampus", name: "Krampus", cost: 6, atk: 6, hp: 4,
    rarity: "epica", keywords: [], death: "explode2", art: krampus,
    text: "**Al morir:** hace 2 de daño a todos los monstruos enemigos.",
  },
  {
    id: "santa-muerte", name: "La Santa Muerte", cost: 6, atk: 5, hp: 6,
    rarity: "legendaria", keywords: ["robo-vida"], death: "draw1", art: santaMuerte,
    text: "**Robo de vida:** su daño te cura. **Al morir:** robas una carta.",
  },
  {
    id: "dracula", name: "Conde Drácula", cost: 7, atk: 6, hp: 6,
    rarity: "legendaria", keywords: ["robo-vida", "rapidez"], art: dracula,
    text: "**Rapidez y Robo de vida:** ataca al entrar; su daño te cura.",
  },
  {
    id: "demonio", name: "Demonio Mayor", cost: 8, atk: 8, hp: 8,
    rarity: "epica", keywords: [], cry: "dmgHero3", art: demonio,
    text: "**Al entrar:** hace 3 de daño al héroe enemigo.",
  },
  {
    id: "kraken", name: "Kraken", cost: 9, atk: 9, hp: 9,
    rarity: "legendaria", keywords: ["provocar"], art: kraken, artPos: "center 42%",
    text: "**Provocar:** los enemigos deben atacarle a él primero.",
  },
  // ── Las 22 leyendas que completaron las 40 ─────────────────────────────
  {
    id: "murcielago", name: "Murciélago Vampiro", cost: 1, atk: 1, hp: 2,
    rarity: "comun", keywords: ["robo-vida"], art: murcielago,
    text: "**Robo de vida:** el daño que hace cura a tu héroe.",
  },
  {
    id: "viuda-negra", name: "Viuda Negra", cost: 1, atk: 1, hp: 2,
    rarity: "rara", keywords: ["veneno"], art: viudaNegra,
    text: "**Veneno:** destruye a cualquier monstruo al que dañe.",
  },
  {
    id: "gargola", name: "Gárgola", cost: 2, atk: 2, hp: 3,
    rarity: "comun", keywords: ["piel"], art: gargola,
    text: "**Piel de piedra:** recibe 1 menos de daño de cada golpe.",
  },
  {
    id: "sirena", name: "Sirena Maldita", cost: 2, atk: 2, hp: 3,
    rarity: "rara", keywords: ["congelar"], art: sirena,
    text: "**Congelar:** cuando ataca a un monstruo, lo congela: no ataca en su próximo turno.",
  },
  {
    id: "perro-negro", name: "Perro Negro", cost: 2, atk: 3, hp: 2,
    rarity: "rara", keywords: ["rapidez"], art: perroNegro,
    text: "**Rapidez:** puede atacar el turno en que entra.",
  },
  {
    id: "duende", name: "Duende Oscuro", cost: 2, atk: 2, hp: 2,
    rarity: "comun", keywords: [], cry: "gainMana", art: duende,
    text: "**Al entrar:** ganas 1 de maná este turno.",
  },
  {
    id: "jinete", name: "Jinete Sin Cabeza", cost: 3, atk: 3, hp: 3,
    rarity: "epica", keywords: ["rapidez"], art: jinete,
    text: "**Rapidez:** puede atacar el turno en que entra.",
  },
  {
    id: "carmilla", name: "Carmilla", cost: 3, atk: 3, hp: 2,
    rarity: "epica", keywords: ["robo-vida", "rapidez"], art: carmilla,
    text: "**Rapidez y Robo de vida:** ataca al entrar; su daño te cura.",
  },
  {
    id: "hombre-del-saco", name: "Hombre del Saco", cost: 3, atk: 3, hp: 4,
    rarity: "comun", keywords: ["provocar"], art: hombreDelSaco,
    text: "**Provocar:** los enemigos deben atacarle a él primero.",
  },
  {
    id: "silbon", name: "El Silbón", cost: 3, atk: 3, hp: 3,
    rarity: "rara", keywords: [], cry: "freezeStrongest", art: silbon,
    text: "**Al entrar:** congela al monstruo enemigo más fuerte: no ataca en su próximo turno.",
  },
  {
    id: "minotauro", name: "Minotauro", cost: 4, atk: 5, hp: 4,
    rarity: "comun", keywords: [], art: minotauro,
    text: "Sin habilidad especial: pura fuerza bruta.",
  },
  {
    id: "hidra", name: "Hidra", cost: 4, atk: 3, hp: 5,
    rarity: "epica", keywords: [], death: "summonSerpiente", art: hidra,
    text: "**Al morir:** invoca una Serpiente 1/1.",
  },
  {
    id: "anubis", name: "Anubis", cost: 4, atk: 4, hp: 4,
    rarity: "epica", keywords: [], death: "draw1", art: anubis,
    text: "**Al morir:** robas una carta.",
  },
  {
    id: "nigromante", name: "Nigromante", cost: 4, atk: 3, hp: 4,
    rarity: "epica", keywords: [], cry: "summonSkeleton", art: nigromante,
    text: "**Al entrar:** invoca un Esqueleto 1/1.",
  },
  {
    id: "dama-blanco", name: "Dama de Blanco", cost: 4, atk: 3, hp: 4,
    rarity: "rara", keywords: ["escudo"], cry: "healMostDamaged3", art: damaBlanco,
    text: "**Escudo:** ignora el primer daño. **Al entrar:** cura 3 al aliado más dañado; si sobra, al siguiente; si ninguno puede, a ella.",
  },
  {
    id: "golem", name: "Gólem de Piedra", cost: 5, atk: 3, hp: 8,
    rarity: "epica", keywords: ["provocar", "escudo"], art: golem,
    text: "**Provocar y Escudo:** le atacan primero e ignora el primer daño.",
  },
  {
    id: "basilisco", name: "Basilisco", cost: 5, atk: 4, hp: 4,
    rarity: "epica", keywords: ["veneno"], art: basilisco,
    text: "**Veneno:** destruye a cualquier monstruo al que dañe.",
  },
  {
    id: "quimera", name: "Quimera", cost: 5, atk: 4, hp: 5,
    rarity: "epica", keywords: ["furia"], art: quimera,
    text: "**Furia:** puede atacar dos veces por turno.",
  },
  {
    id: "fenrir", name: "Fenrir", cost: 7, atk: 6, hp: 5,
    rarity: "epica", keywords: [], cry: "destroyWeakest", art: fenrir,
    text: "**Al entrar:** devora al monstruo enemigo más débil (el de menos vida).",
  },
  {
    id: "dragon-espectral", name: "Dragón Espectral", cost: 8, atk: 7, hp: 7,
    rarity: "epica", keywords: ["sigilo"], art: dragonEspectral, artPos: "center 16%",
    text: "**Sigilo:** no puede ser atacado hasta que ataque.",
  },
  {
    id: "lucifer", name: "Lucifer", cost: 9, atk: 8, hp: 8,
    rarity: "legendaria", keywords: ["castigo"], art: lucifer,
    text: "**Castigo:** cuando es atacado, hace 2 de daño extra al atacante.",
  },
  {
    id: "cthulhu", name: "Cthulhu", cost: 10, atk: 10, hp: 10,
    rarity: "legendaria", keywords: [], cry: "dmgAll2", art: cthulhu,
    text: "**Al entrar:** hace 2 de daño a todos los monstruos enemigos.",
  },
];

/**
 * Mazo de 45, como antes: las 40 leyendas, con copia extra de 5 cartas
 * baratas para que los primeros turnos siempre tengan algo que jugar.
 */
export const DECK_LIST: string[] = [
  "esqueleto-guerrero", "esqueleto-guerrero", "murcielago", "murcielago", "viuda-negra",
  "zombi", "zombi", "fantasma", "chupacabras", "gargola", "gargola", "sirena",
  "perro-negro", "duende", "duende",
  "bruja", "momia", "coco", "jinete", "carmilla", "hombre-del-saco", "silbon",
  "hombre-lobo", "peste", "medusa", "minotauro", "hidra", "anubis", "nigromante", "dama-blanco",
  "banshee", "frankenstein", "llorona", "golem", "basilisco", "quimera",
  "krampus", "santa-muerte", "dracula", "fenrir", "demonio", "dragon-espectral",
  "kraken", "lucifer", "cthulhu",
];

/** Monstruos invocados por habilidades; no forman parte del mazo. */
export const TOKENS: Record<string, CardDef> = {
  esqueleto: {
    id: "esqueleto", name: "Esqueleto", cost: 1, atk: 1, hp: 1,
    rarity: "comun", keywords: [], art: esqueletoGuerrero,
    text: "Sin habilidad especial.",
  },
  "zombi-token": {
    id: "zombi-token", name: "Zombie", cost: 1, atk: 1, hp: 1,
    rarity: "comun", keywords: [], art: zombi,
    text: "Sin habilidad especial.",
  },
  serpiente: {
    id: "serpiente", name: "Serpiente", cost: 1, atk: 1, hp: 1,
    rarity: "comun", keywords: [], art: hidra, artPos: "center 30%",
    text: "Sin habilidad especial.",
  },
};

export const CARD_BY_ID: Record<string, CardDef> = Object.fromEntries(
  [...CARDS, ...Object.values(TOKENS)].map((c) => [c.id, c]),
);

/** El Señor de las Sombras se retrataba con Drácula, como antes. */
export const ENEMY_ART = dracula;

/** Avatares de leyenda del perfil: los 16 de antes. */
export const AVATARS: { id: string; name: string; art: string }[] = [
  { id: "hombre-lobo", name: "Hombre Lobo", art: hombreLobo },
  { id: "dracula", name: "Conde Drácula", art: dracula },
  { id: "llorona", name: "La Llorona", art: llorona },
  { id: "zombi", name: "Zombie", art: zombi },
  { id: "fantasma", name: "Fantasma", art: fantasma },
  { id: "bruja", name: "Bruja del Bosque", art: bruja },
  { id: "medusa", name: "Medusa", art: medusa },
  { id: "coco", name: "El Coco", art: coco },
  { id: "carmilla", name: "Carmilla", art: carmilla },
  { id: "jinete", name: "Jinete Sin Cabeza", art: jinete },
  { id: "santa-muerte", name: "La Santa Muerte", art: santaMuerte },
  { id: "anubis", name: "Anubis", art: anubis },
  { id: "fenrir", name: "Fenrir", art: fenrir },
  { id: "lucifer", name: "Lucifer", art: lucifer },
  { id: "cthulhu", name: "Cthulhu", art: cthulhu },
  { id: "kraken", name: "Kraken", art: kraken },
];

/**
 * Avatares que solo existían en la versión intermedia. Si el perfil
 * guardado usa uno, su foto se sigue viendo tal cual.
 */
export const LEGACY_AVATAR_ART: Record<string, string> = {
  muerte,
  "rey-calabaza": reyCalabaza,
  fenix,
  "dragon-huesos": dragonHuesos,
  "caballero-negro": caballeroNegro,
  manticora,
};
