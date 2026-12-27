// Guardado local de la app Android.
//
// En el Space de Muse el perfil y el historial viven en el servidor;
// en el APK no hay servidor, así que la misma interfaz se guarda en el
// propio móvil (localStorage de la WebView): nombre, foto o avatar,
// dificultad, música, tutorial visto, récord e historial de partidas.
// Los datos de la app son aparte de los del Space y funcionan sin
// conexión. Si el guardado falla (almacenamiento lleno), el juego
// sigue funcionando con lo que haya en memoria.

export type Difficulty = "facil" | "medio" | "dificil";

export interface Profile {
  name: string;
  avatarKind: "card" | "upload";
  avatarCardId: string;
  avatarUrl: string | null;
  difficulty: Difficulty;
  musicOn: boolean;
  sfxOn: boolean;
  tutorialSeen: boolean;
  wins: number;
  losses: number;
  draws: number;
}

export interface MatchRecord {
  id: number;
  result: "win" | "loss" | "draw";
  difficulty: Difficulty;
  turns: number;
  cardsPlayed: number;
  enemyCardsPlayed: number;
  damageDealt: number;
  damageTaken: number;
  playerHp: number;
  enemyHp: number;
  durationSeconds: number;
  surrendered: boolean;
  playedAt: string;
}

export interface Historial {
  played: number;
  wins: number;
  losses: number;
  draws: number;
  detailedCount: number;
  matches: MatchRecord[];
}

interface StoredState {
  profile: Profile;
  matches: MatchRecord[];
  nextMatchId: number;
  usernameMigratedToTony00K?: boolean;
  nameMigratedToAntonioSanchezArocas?: boolean;
  nameMigratedToAntonioSanchezArocasV2?: boolean;
}

const STORAGE_KEY = "reino-de-las-sombras-v1";

const DEFAULT_PROFILE: Profile = {
  name: "username",
  avatarKind: "card",
  avatarCardId: "hombre-lobo",
  avatarUrl: null,
  difficulty: "medio",
  musicOn: true,
  sfxOn: true,
  tutorialSeen: false,
  wins: 0,
  losses: 0,
  draws: 0,
};

let memoryState: StoredState | null = null;

function isDifficulty(value: unknown): value is Difficulty {
  return value === "facil" || value === "medio" || value === "dificil";
}

function sanitizeProfile(raw: unknown): Profile {
  const p = (raw ?? {}) as Partial<Profile>;
  return {
    name:
      typeof p.name === "string" && p.name.trim()
        ? p.name.trim().slice(0, 24)
        : DEFAULT_PROFILE.name,
    avatarKind: p.avatarKind === "upload" ? "upload" : "card",
    avatarCardId:
      typeof p.avatarCardId === "string" && p.avatarCardId
        ? p.avatarCardId
        : DEFAULT_PROFILE.avatarCardId,
    avatarUrl: typeof p.avatarUrl === "string" ? p.avatarUrl : null,
    difficulty: isDifficulty(p.difficulty)
      ? p.difficulty
      : DEFAULT_PROFILE.difficulty,
    musicOn: p.musicOn !== false,
    sfxOn: p.sfxOn !== false,
    tutorialSeen: p.tutorialSeen === true,
    wins: Math.max(0, Math.floor(Number(p.wins) || 0)),
    losses: Math.max(0, Math.floor(Number(p.losses) || 0)),
    draws: Math.max(0, Math.floor(Number(p.draws) || 0)),
  };
}

function sanitizeMatch(raw: unknown): MatchRecord | null {
  const m = (raw ?? {}) as Partial<MatchRecord>;
  if (m.result !== "win" && m.result !== "loss" && m.result !== "draw") {
    return null;
  }
  const num = (value: unknown) => Math.max(0, Math.floor(Number(value) || 0));
  return {
    id: num(m.id),
    result: m.result,
    difficulty: isDifficulty(m.difficulty) ? m.difficulty : "dificil",
    turns: num(m.turns),
    cardsPlayed: num(m.cardsPlayed),
    enemyCardsPlayed: num(m.enemyCardsPlayed),
    damageDealt: num(m.damageDealt),
    damageTaken: num(m.damageTaken),
    playerHp: num(m.playerHp),
    enemyHp: num(m.enemyHp),
    durationSeconds: num(m.durationSeconds),
    surrendered: m.surrendered === true,
    playedAt:
      typeof m.playedAt === "string" && !Number.isNaN(Date.parse(m.playedAt))
        ? m.playedAt
        : new Date().toISOString(),
  };
}

function loadState(): StoredState {
  if (memoryState) return memoryState;
  let state: StoredState = {
    profile: { ...DEFAULT_PROFILE },
    matches: [],
    nextMatchId: 1,
    usernameMigratedToTony00K: true,
    nameMigratedToAntonioSanchezArocas: true,
    nameMigratedToAntonioSanchezArocasV2: true,
  };
  let needsNameMigration = false;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredState>;
      const matches = Array.isArray(parsed.matches)
        ? parsed.matches
            .map(sanitizeMatch)
            .filter((m): m is MatchRecord => m !== null)
        : [];
      const profile = sanitizeProfile(parsed.profile);
      const needsUsernameMigration =
        parsed.usernameMigratedToTony00K !== true;
      needsNameMigration =
        parsed.nameMigratedToAntonioSanchezArocasV2 !== true;
      const legacyName = profile.name.trim().toLowerCase();
      if (
        needsNameMigration &&
        (needsUsernameMigration ||
          legacyName === "tony_00k" ||
          legacyName === "toni")
      ) {
        // Actualización v1.7: el nombre pasa una sola vez a
        // Antonio Sánchez Arocas. La foto/avatar, la dificultad,
        // el récord y el historial quedan como estaban. Quien
        // entra por primera vez sigue viendo «username», y un
        // nombre editado a mano no se sobrescribe.
        profile.name = "Antonio Sánchez Arocas";
      }
      state = {
        profile,
        matches,
        nextMatchId: Math.max(
          1,
          Math.floor(Number(parsed.nextMatchId) || 1),
          ...matches.map((m) => m.id + 1),
        ),
        usernameMigratedToTony00K: true,
        nameMigratedToAntonioSanchezArocas: true,
    nameMigratedToAntonioSanchezArocasV2: true,
      };
    }
  } catch {
    // Guardado ilegible: se empieza de cero, sin romper el juego.
  }
  memoryState = state;
  if (needsNameMigration) persist(state);
  return state;
}

function persist(state: StoredState): void {
  memoryState = state;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Sin sitio en el almacenamiento: queda en memoria para esta sesión.
  }
}

export interface SaveProfileArgs {
  name?: string;
  avatarKind?: "card" | "upload";
  avatarCardId?: string;
  difficulty?: Difficulty;
  musicOn?: boolean;
  sfxOn?: boolean;
  tutorialSeen?: boolean;
}

export interface RecordResultArgs {
  result: "win" | "loss" | "draw";
  difficulty?: Difficulty;
  turns?: number;
  cardsPlayed?: number;
  enemyCardsPlayed?: number;
  damageDealt?: number;
  damageTaken?: number;
  playerHp?: number;
  enemyHp?: number;
  durationSeconds?: number;
  surrendered?: boolean;
}

export const api = {
  async getProfile(_args: Record<string, never>): Promise<Profile> {
    return { ...loadState().profile };
  },

  async saveProfile(args: SaveProfileArgs): Promise<Profile> {
    const state = loadState();
    const profile = { ...state.profile };
    if (args.name !== undefined) {
      const name = args.name.trim().slice(0, 24);
      if (!name) throw new Error("Escribe un nombre.");
      profile.name = name;
    }
    if (args.avatarKind !== undefined) profile.avatarKind = args.avatarKind;
    if (args.avatarCardId !== undefined) {
      profile.avatarCardId = args.avatarCardId;
    }
    if (args.difficulty !== undefined) profile.difficulty = args.difficulty;
    if (args.musicOn !== undefined) profile.musicOn = args.musicOn;
    if (args.sfxOn !== undefined) profile.sfxOn = args.sfxOn;
    if (args.tutorialSeen !== undefined) {
      profile.tutorialSeen = args.tutorialSeen;
    }
    persist({ ...state, profile });
    return { ...profile };
  },

  async uploadAvatar(args: {
    dataBase64: string;
    contentType: "image/jpeg" | "image/png" | "image/webp";
  }): Promise<Profile> {
    const state = loadState();
    const profile: Profile = {
      ...state.profile,
      avatarKind: "upload",
      avatarUrl: `data:${args.contentType};base64,${args.dataBase64}`,
    };
    persist({ ...state, profile });
    return { ...profile };
  },

  async recordResult(args: RecordResultArgs): Promise<Profile> {
    const state = loadState();
    const profile = {
      ...state.profile,
      wins: state.profile.wins + (args.result === "win" ? 1 : 0),
      losses: state.profile.losses + (args.result === "loss" ? 1 : 0),
      draws: state.profile.draws + (args.result === "draw" ? 1 : 0),
    };
    const match: MatchRecord = {
      id: state.nextMatchId,
      result: args.result,
      difficulty: args.difficulty ?? state.profile.difficulty,
      turns: args.turns ?? 0,
      cardsPlayed: args.cardsPlayed ?? 0,
      enemyCardsPlayed: args.enemyCardsPlayed ?? 0,
      damageDealt: args.damageDealt ?? 0,
      damageTaken: args.damageTaken ?? 0,
      playerHp: args.playerHp ?? 0,
      enemyHp: args.enemyHp ?? 0,
      durationSeconds: args.durationSeconds ?? 0,
      surrendered: args.surrendered ?? false,
      playedAt: new Date().toISOString(),
    };
    persist({
      profile,
      matches: [...state.matches, match],
      nextMatchId: state.nextMatchId + 1,
      usernameMigratedToTony00K: true,
      nameMigratedToAntonioSanchezArocas: true,
    nameMigratedToAntonioSanchezArocasV2: true,
    });
    return { ...profile };
  },

  async getHistorial(_args: Record<string, never>): Promise<Historial> {
    const state = loadState();
    const matches = [...state.matches].sort((a, b) => b.id - a.id);
    return {
      played: state.profile.wins + state.profile.losses + state.profile.draws,
      wins: state.profile.wins,
      losses: state.profile.losses,
      draws: state.profile.draws,
      detailedCount: matches.length,
      matches: matches.slice(0, 100),
    };
  },
};

// En la app, el tipo de respuesta de cada acción es su valor devuelto.
export type ApiResponse<
  TApi,
  TName extends keyof TApi,
> = TApi[TName] extends (...args: never[]) => Promise<infer R> ? R : never;
