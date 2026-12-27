// Reino de las Sombras con la interfaz de antes: el menú con su abanico
// de cartas, el tablero con las dos zonas punteadas, la mano deslizable
// y los botones de siempre. El perfil (nombre, foto, dificultad, música)
// se guarda en el servidor y se mantiene aunque cierres el juego.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
// En la app no hay servidor: el límite del nombre es el mismo (24).
const FIELDS = { saveProfile: { name: { maxLength: 24, required: true } } };
import { api, type ApiResponse } from "./api";
import fondo from "./assets/fondo.jpg";
import { CardFace, HeroBar, MinionTile, type Floater } from "./components";
import { TutorialOverlay } from "./tutorial";
import { AVATARS, CARDS, CARD_BY_ID, ENEMY_ART, LEGACY_AVATAR_ART, type CardDef } from "./game/cards";
import type { Difficulty } from "./game/ai";
import { audio } from "./game/audio";
import { APP_VERSION, checkForUpdate, type UpdateInfo } from "./game/update";
import {
  BOARD_LIMIT,
  attack,
  canAttack,
  cloneState,
  effAtk,
  legalTargets,
  newGame,
  playCard,
  startTurn,
  type GameEvent,
  type GameState,
  type Side,
  type Target,
} from "./game/engine";

type Profile = ApiResponse<typeof api, "getProfile">;
type Screen = "menu" | "como" | "coleccion" | "historial" | "creditos" | "perfil" | "game";

/* Perfil de quien entra por primera vez, sin nada guardado todavía: el
   nombre de usuario pone «username» hasta que lo cambie en su perfil.
   En cuanto carga el perfil guardado, manda ese (el de Antonio Sánchez Arocas sigue
   siendo Antonio Sánchez Arocas). */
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

/* Los dos héroes empiezan siempre con 30 de vida, sea cual sea la
   dificultad: lo único que cambia es lo bien que juega el rival. */
const DIFFICULTIES: Record<
  Difficulty,
  {
    name: string;
    label: string;
    playRandomChance: number;
    attackMistakeChance: number;
    skipAttackChance: number;
    holdCardChance: number;
  }
> = {
  facil: {
    name: "Fácil",
    label: "FÁCIL",
    playRandomChance: 1,
    attackMistakeChance: 0.85,
    skipAttackChance: 0.45,
    holdCardChance: 0.4,
  },
  medio: {
    name: "Medio",
    label: "MEDIO",
    playRandomChance: 0.65,
    attackMistakeChance: 0.55,
    skipAttackChance: 0.2,
    holdCardChance: 0.2,
  },
  dificil: {
    name: "Difícil",
    label: "DIFÍCIL",
    playRandomChance: 0.25,
    attackMistakeChance: 0.25,
    skipAttackChance: 0.08,
    holdCardChance: 0.05,
  },
};

function avatarSrc(profile: Profile): string {
  if (profile.avatarKind === "upload" && profile.avatarUrl) return profile.avatarUrl;
  return (
    AVATARS.find((a) => a.id === profile.avatarCardId)?.art ??
    CARD_BY_ID[profile.avatarCardId]?.art ??
    LEGACY_AVATAR_ART[profile.avatarCardId] ??
    (CARD_BY_ID["hombre-lobo"] as CardDef).art
  );
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function App() {
  const queryClient = useQueryClient();
  /* Guardado del perfil sin «ecos»: con la conexión lenta, las respuestas
     y recargas de guardados anteriores (por ejemplo, tocar Fácil, Medio y
     Difícil seguidos) llegaban tarde y pisaban la elección actual, así que
     la dificultad parecía cambiar sola sin tocarla. Ahora los guardados se
     envían de uno en uno, se fusionan en el último cambio, la respuesta de
     un guardado ya superado se ignora y ninguna recarga puede revertir un
     cambio aún sin confirmar: manda siempre la última elección del
     jugador y la pantalla no se mueve sola. */
  type ProfilePatch = Parameters<typeof api.saveProfile>[0];
  const pendingPatchRef = useRef<ProfilePatch>({});
  const saveSeqRef = useRef(0);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const profileQuery = useQuery({
    queryKey: ["profile"],
    queryFn: async (): Promise<Profile> => {
      const data = await api.getProfile({});
      return { ...data, ...pendingPatchRef.current };
    },
  });
  const profile = profileQuery.data ?? DEFAULT_PROFILE;
  const [screen, setScreenState] = useState<Screen>("menu");
  // Botón atrás del móvil: vuelve a la pantalla anterior igual que
  // los botones VOLVER, y en el menú sale de la app.
  const screenRef = useRef<Screen>("menu");
  const setScreen = (next: Screen) => {
    const current = screenRef.current;
    if (next === current) return;
    if (next === "menu") {
      window.history.back();
      return;
    }
    screenRef.current = next;
    if (current === "game" && next === "historial") {
      window.history.replaceState({ screen: next }, "");
    } else {
      window.history.pushState({ screen: next }, "");
    }
    setScreenState(next);
  };
  useEffect(() => {
    window.history.replaceState({ screen: "menu" }, "");
    const onPopState = (event: PopStateEvent) => {
      const next = (event.state as { screen?: Screen } | null)?.screen ?? "menu";
      screenRef.current = next;
      setScreenState(next);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const [gameKey, setGameKey] = useState(0);
  const queueProfileSave = (patch: ProfilePatch) => {
    pendingPatchRef.current = { ...pendingPatchRef.current, ...patch };
    const seq = ++saveSeqRef.current;
    queryClient.setQueryData<Profile>(["profile"], (prev) => ({
      ...(prev ?? DEFAULT_PROFILE),
      ...patch,
    }));
    saveChainRef.current = saveChainRef.current.then(async () => {
      if (seq !== saveSeqRef.current) return;
      const toSend = { ...pendingPatchRef.current };
      if (Object.keys(toSend).length === 0) return;
      try {
        const data = await api.saveProfile(toSend);
        if (seq === saveSeqRef.current) {
          pendingPatchRef.current = {};
          queryClient.setQueryData(["profile"], data);
        }
      } catch {
        if (seq === saveSeqRef.current) {
          pendingPatchRef.current = {};
          void queryClient.invalidateQueries({ queryKey: ["profile"] });
        }
      }
    });
  };

  /* La música intenta sonar nada más entrar, sin tocar nada: en cuanto
     el perfil guardado carga (para respetar si la tenía quitada) se
     arranca el audio. Si el móvil lo bloquea hasta el primer gesto, el
     primer toque en cualquier parte —o volver a la pestaña— lo activa,
     sin tener que apagar y encender el botón de música.
     Y al salir del juego dejando la aplicación abierta (botón de
     inicio, otra app, pantalla bloqueada) la música deja de sonar;
     al volver, sigue sonando si estaba puesta. */
  useEffect(() => {
    const unlock = () => audio.unlock();
    const pause = () => audio.pauseForBackground();
    const onVisibility = () => {
      if (document.visibilityState === "visible") audio.unlock();
      else audio.pauseForBackground();
    };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("touchstart", unlock, { capture: true, passive: true });
    window.addEventListener("click", unlock, true);
    window.addEventListener("keydown", unlock, true);
    window.addEventListener("focus", unlock);
    window.addEventListener("pageshow", unlock);
    window.addEventListener("blur", pause);
    window.addEventListener("pagehide", pause);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("touchstart", unlock, true);
      window.removeEventListener("click", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("focus", unlock);
      window.removeEventListener("pageshow", unlock);
      window.removeEventListener("blur", pause);
      window.removeEventListener("pagehide", pause);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    audio.setMusic(profile.musicOn);
    audio.setSfx(profile.sfxOn);
    if (profileQuery.isSuccess || profileQuery.isError) audio.unlock();
  }, [profile.musicOn, profile.sfxOn, profileQuery.isSuccess, profileQuery.isError]);

  const toggleMusic = () => {
    audio.unlock();
    const current = queryClient.getQueryData<Profile>(["profile"]) ?? profile;
    const next = !current.musicOn;
    audio.setMusic(next);
    queueProfileSave({ musicOn: next });
  };
  const toggleSfx = () => {
    audio.unlock();
    const current = queryClient.getQueryData<Profile>(["profile"]) ?? profile;
    const next = !current.sfxOn;
    audio.setSfx(next);
    if (next) audio.sfx("select");
    queueProfileSave({ sfxOn: next });
  };

  return (
    <div id="app" style={{ backgroundImage: `url(${fondo})` }}>
      {screen === "menu" && (
        <MenuScreen
          profile={profile}
          onPlay={() => {
            audio.unlock();
            audio.sfx("play");
            setGameKey((k) => k + 1);
            setScreen("game");
          }}
          onComo={() => {
            audio.sfx("select");
            setScreen("como");
          }}
          onColeccion={() => {
            audio.sfx("select");
            setScreen("coleccion");
          }}
          onHistorial={() => {
            audio.sfx("select");
            setScreen("historial");
          }}
          onCreditos={() => {
            audio.sfx("select");
            setScreen("creditos");
          }}
          onPerfil={() => {
            audio.sfx("select");
            setScreen("perfil");
          }}
          onDifficulty={(d) => {
            const current = queryClient.getQueryData<Profile>(["profile"]) ?? profile;
            if (current.difficulty === d) return;
            audio.sfx("select");
            queueProfileSave({ difficulty: d });
          }}
          onToggleMusic={toggleMusic}
        />
      )}
      {screen === "como" && (
        <ComoScreen
          profile={profile}
          onBack={() => {
            audio.sfx("select");
            setScreen("menu");
          }}
        />
      )}
      {screen === "coleccion" && (
        <ColeccionScreen
          onBack={() => {
            audio.sfx("select");
            setScreen("menu");
          }}
        />
      )}
      {screen === "historial" && (
        <HistorialScreen
          profile={profile}
          onBack={() => {
            audio.sfx("select");
            setScreen("menu");
          }}
        />
      )}
      {screen === "creditos" && (
        <CreditosScreen
          onBack={() => {
            audio.sfx("select");
            setScreen("menu");
          }}
        />
      )}
      {screen === "perfil" && (
        <PerfilScreen profile={profile} onBack={() => setScreen("menu")} />
      )}
      {screen === "game" && (
        <GameScreen
          key={gameKey}
          profile={profile}
          difficulty={profile.difficulty}
          profileLoaded={profileQuery.isSuccess}
          onTutorialSeen={() => queueProfileSave({ tutorialSeen: true })}
          onExit={() => setScreen("menu")}
          onShowHistorial={() => setScreen("historial")}
          onToggleMusic={toggleMusic}
          onToggleSfx={toggleSfx}
        />
      )}
    </div>
  );
}

function MusicPill({ profile, onToggleMusic }: { profile: Profile; onToggleMusic: () => void }) {
  return (
    <button
      type="button"
      className={`music-pill music-toggle${profile.musicOn ? "" : " off"}`}
      aria-pressed={profile.musicOn}
      aria-label="Activar o quitar la música tenebrosa"
      onClick={onToggleMusic}
    >
      {profile.musicOn ? "🎵 MÚSICA: SÍ" : "🔇 MÚSICA: NO"}
    </button>
  );
}

// ── Aviso de actualización ──────────────────────────────────────────────────

/* Al abrir el menú se mira en GitHub si hay una versión más nueva que la
   instalada; si la hay, sale este aviso con el botón para descargar el
   APK nuevo. Sin conexión o sin versión nueva no aparece nada. */
function UpdateBanner() {
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void checkForUpdate().then((info) => {
      if (!cancelled) setUpdate(info);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!update || dismissed) return null;
  return (
    <div className="update-banner" role="status">
      <button
        type="button"
        className="update-dismiss"
        aria-label="Ocultar aviso de actualización"
        onClick={() => setDismissed(true)}
      >
        ✕
      </button>
      <p className="update-text">
        ⬆ Hay una versión nueva del juego: <b>v{update.version}</b>
        <br />
        Se instala encima de esta, sin perder tu perfil ni tu Historial.
      </p>
      <a
        className="btn update-download"
        href={update.downloadUrl}
        target="_blank"
        rel="noreferrer"
      >
        DESCARGAR ACTUALIZACIÓN
      </a>
    </div>
  );
}

// ── Menú ────────────────────────────────────────────────────────────────────

function MenuScreen({
  profile,
  onPlay,
  onComo,
  onColeccion,
  onHistorial,
  onCreditos,
  onPerfil,
  onDifficulty,
  onToggleMusic,
}: {
  profile: Profile;
  onPlay: () => void;
  onComo: () => void;
  onColeccion: () => void;
  onHistorial: () => void;
  onCreditos: () => void;
  onPerfil: () => void;
  onDifficulty: (d: Difficulty) => void;
  onToggleMusic: () => void;
}) {
  const fan = ["dracula", "llorona", "zombi"]
    .map((id) => CARD_BY_ID[id])
    .filter((c): c is CardDef => Boolean(c));
  return (
    <section id="menu" className="screen active">
      <h1 className="game-title">
        REINO DE
        <br />
        LAS SOMBRAS
      </h1>
      <div className="fan">
        {fan.map((def) => (
          <CardFace key={def.id} def={def} size="small" />
        ))}
      </div>
      <div className="difficulty" role="radiogroup" aria-label="Selector de dificultad">
        <div className="difficulty-label">DIFICULTAD</div>
        <div className="difficulty-options">
          {(Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              className={`diff-btn${profile.difficulty === d ? " selected" : ""}`}
              data-difficulty={d}
              role="radio"
              aria-checked={profile.difficulty === d}
              onClick={() => onDifficulty(d)}
            >
              {DIFFICULTIES[d].label}
            </button>
          ))}
        </div>
      </div>
      <UpdateBanner />
      <div className="menu-btns">
        <button type="button" className="btn primary" onClick={onPlay}>
          ▶&ensp;JUGAR PARTIDA
        </button>
        <button type="button" className="btn" onClick={onComo}>
          CÓMO JUGAR
        </button>
        <button type="button" className="btn" onClick={onColeccion}>
          COLECCIÓN DE CARTAS
        </button>
        <div className="menu-btns-row">
          <button type="button" className="btn" onClick={onHistorial}>
            📜 HISTORIAL
          </button>
          <button type="button" className="btn" onClick={onCreditos}>
            © CRÉDITOS
          </button>
        </div>
      </div>
      <div className="menu-pills">
        <button
          type="button"
          className="profile-pill"
          aria-label="Editar tu perfil: tu nombre y tu foto"
          onClick={onPerfil}
        >
          <img src={avatarSrc(profile)} alt="" draggable={false} />
          <span id="menu-profile-name">{profile.name}</span>
          <span className="pencil" aria-hidden="true">
            ✎
          </span>
        </button>
        <MusicPill profile={profile} onToggleMusic={onToggleMusic} />
      </div>
      <p className="menu-note">40 leyendas te esperan: Drácula, La Llorona, zombies, Cthulhu…</p>
      <p className="menu-copy">
        © 2026 Antonio Sánchez Arocas · Licencia CC BY-NC-SA 4.0 · v{APP_VERSION}
      </p>
    </section>
  );
}

// ── Cómo jugar ──────────────────────────────────────────────────────────────

function ComoScreen({ profile, onBack }: { profile: Profile; onBack: () => void }) {
  return (
    <section id="como" className="screen page active">
      <h2>Cómo jugar</h2>
      <div className="scroll">
        <div className="panel">
          <p>
            Eres <b>{profile.name}</b>, señor de la noche. Tu rival es el{" "}
            <b>Señor de las Sombras</b>. Gana quien deje la vida del héroe rival a <b>0</b>{" "}
            (empiezáis con 30). En el menú, toca tu foto y tu nombre para editar tu perfil.
          </p>
          <p>
            Al entrar en tu <b>primera partida</b> sale un <b>tutorial guiado</b> sobre el
            tablero que te enseña a jugar paso a paso. Puedes saltarlo con <b>SALTAR</b> y
            repetirlo cuando quieras desde <b>☰ Menú → VER TUTORIAL</b> dentro de la partida.
          </p>
          <p>
            En el menú eliges la <b>dificultad</b>: los dos empezáis siempre con{" "}
            <b>30 de vida</b>; lo que cambia es lo bien que juega el Señor. En <b>Fácil</b> juega
            al azar, a menudo se guarda cartas sin jugar y muchas veces ni ataca; en{" "}
            <b>Medio</b> se equivoca a menudo y a veces se guarda cartas o no ataca; en{" "}
            <b>Difícil</b> es el que mejor juega, pero ahora también se despista de vez en
            cuando.
          </p>
          <p>
            En <b>📜 HISTORIAL</b>, en el menú, quedan guardadas tus partidas jugadas,
            ganadas y perdidas, con el detalle de cada una: fecha, dificultad, turnos,
            duración, vida final, cartas jugadas y daño. Rendirse también cuenta como
            derrota.
          </p>
          <ul>
            <li>
              Empezáis cada uno con <b>2 de maná</b>. En cada turno siguiente ganas{" "}
              <b>1 cristal de maná</b> más (hasta 10) y se te rellena. Robas 1 carta.
            </li>
            <li>
              Si tienes muchas cartas, <b>desliza tu mano con el dedo</b> hacia los lados para
              verlas todas. Toca una carta para verla y pulsa <b>Jugar carta</b>. Cuesta el maná
              del cristal azul.
            </li>
            <li>
              ¿Te has equivocado de carta? Antes de terminar tu turno (y antes de atacar) pulsa{" "}
              <b>↩ Retirar carta</b>: la última carta que hayas jugado vuelve a tu mano, recuperas
              su maná y puedes escoger otra. En la vista previa, <b>Elegir otra</b> cierra la
              carta sin jugarla.
            </li>
            <li>
              Los monstruos recién jugados <b>duermen</b> un turno (💤), salvo los de{" "}
              <b className="kw">Rapidez</b>.
            </li>
            <li>
              Para atacar: toca tu monstruo con <b>brillo verde</b> y luego toca un monstruo
              enemigo o al héroe rival. Ambos se hacen daño a la vez.
            </li>
            <li>
              Puedes tener hasta <b>5 monstruos</b> en el tablero y 8 cartas en la mano.
            </li>
            <li>Si se te acaba el mazo, la niebla te hará daño creciente cada turno. ¡No te duermas!</li>
          </ul>
          <p>
            <b>Habilidades</b>
          </p>
          <ul>
            <li>
              <b className="kw">Rapidez</b>: puede atacar el turno en que entra.
            </li>
            <li>
              <b className="kw">Furia</b>: puede atacar dos veces por turno.
            </li>
            <li>
              <b className="kw">Provocar</b>: los enemigos deben atacarle a él primero.
            </li>
            <li>
              <b className="kw">Escudo</b>: ignora el primer daño que reciba.
            </li>
            <li>
              <b className="kw">Sigilo</b>: no puede ser atacado hasta que él ataque (se ve
              semitransparente).
            </li>
            <li>
              <b className="kw">Veneno</b>: destruye a cualquier monstruo al que dañe.
            </li>
            <li>
              <b className="kw">Robo de vida</b>: el daño que hace cura a tu héroe.
            </li>
            <li>
              <b className="kw">Congelar</b>: el monstruo congelado (❄) no puede atacar en su
              próximo turno.
            </li>
            <li>
              <b className="kw">Piel de piedra</b>: recibe 1 menos de daño de cada golpe.
            </li>
            <li>
              <b className="kw">Regeneración</b>: al principio de tu turno recupera 2 de vida.
            </li>
            <li>
              <b className="kw">Castigo</b>: cuando es atacado, hace 2 de daño extra al atacante.
            </li>
            <li>
              <b className="kw">Al entrar</b>: efecto que ocurre en cuanto juegas la carta.
            </li>
            <li>
              <b className="kw">Al morir</b>: efecto que ocurre cuando el monstruo muere.
            </li>
          </ul>
          <p>
            Consejo: guarda tus leyendas caras para el final… pero no dejes que el Señor de las
            Sombras te aplaste antes.
          </p>
        </div>
      </div>
      <div className="back-row">
        <button type="button" className="btn" onClick={onBack}>
          ← VOLVER
        </button>
      </div>
    </section>
  );
}

// ── Créditos y licencia ─────────────────────────────────────────────────────
// El juego es de Antonio Sánchez Arocas y se comparte con licencia libre Creative Commons
// BY-NC-SA 4.0: copiarlo y modificarlo gratis, citando al autor, sin
// venderlo y compartiendo las versiones nuevas con la misma licencia.
// Así queda preparado por si algún día se sube a alguna plataforma.

function CreditosScreen({ onBack }: { onBack: () => void }) {
  return (
    <section id="creditos" className="screen page active">
      <h2>Créditos y licencia</h2>
      <div className="scroll">
        <div className="panel creditos-panel">
          <p className="creditos-title">REINO DE LAS SOMBRAS</p>
          <p className="creditos-copy">© 2026 Antonio Sánchez Arocas</p>
          <p>
            Juego de cartas creado por <b>Antonio Sánchez Arocas</b>: la idea, las 40 leyendas, sus
            habilidades y las reglas son suyas. La programación y las ilustraciones se
            hicieron con ayuda de <b>Muse</b>, la inteligencia artificial de Meta,
            siguiendo sus indicaciones.
          </p>

          <h3>Licencia del juego</h3>
          <p>
            Este juego se comparte con la licencia libre{" "}
            <b>
              Creative Commons Atribución-NoComercial-CompartirIgual 4.0 Internacional
              (CC BY-NC-SA 4.0)
            </b>
            . En resumen, puedes:
          </p>
          <ul>
            <li>
              <b>Copiarlo y compartirlo gratis</b>, con quien quieras y en cualquier
              formato.
            </li>
            <li>
              <b>Modificarlo</b> y crear versiones nuevas a partir de él.
            </li>
          </ul>
          <p>Siempre que cumplas estas condiciones:</p>
          <ul>
            <li>
              <b>Citar a Antonio Sánchez Arocas</b> como autor del juego, enlazar a esta licencia e indicar
              si has hecho cambios.
            </li>
            <li>
              <b>No venderlo</b> ni usarlo con fines comerciales: nada de cobrar por el
              juego ni de ganar dinero con él.
            </li>
            <li>
              <b>Compartir igual</b>: las versiones que publiques deben llevar esta misma
              licencia CC BY-NC-SA 4.0.
            </li>
          </ul>
          <p>
            El texto completo de la licencia está en{" "}
            <a
              href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es"
              target="_blank"
              rel="noreferrer"
            >
              creativecommons.org/licenses/by-nc-sa/4.0
            </a>
            . Una vez compartido con esta licencia, el permiso no se puede retirar para
            las copias que ya se hayan repartido. El juego se ofrece tal cual, sin
            garantías.
          </p>
          <p>
            Si algún día se sube a una plataforma, hay que mantener esta pantalla de
            créditos y recordar que con esta licencia no se puede cobrar por el juego.
            Para venderlo o usarlo con fines comerciales haría falta el permiso de Antonio Sánchez Arocas.
          </p>

          <h3>Ilustraciones</h3>
          <p>
            Las ilustraciones de las 40 cartas, los avatares de leyenda y el fondo del
            castillo son imágenes generadas con inteligencia artificial para este juego.
            Drácula, La Llorona, el Coco y las demás criaturas son leyendas populares y
            clásicos de la literatura, sin dueño.
          </p>
          <p>
            Tu foto de perfil, si subes una desde tu galería, es tuya: no forma parte del
            juego ni de su licencia.
          </p>

          <h3>Música y sonidos</h3>
          <p>
            La música tenebrosa y los efectos de sonido se generan dentro del propio
            juego con WebAudio. No se usa ninguna canción ni sonido de terceros.
          </p>

          <h3>Fuentes</h3>
          <p>
            Las letras del juego son <b>Cinzel</b> y <b>Alegreya Sans</b>, de Google
            Fonts, con licencia SIL Open Font License 1.1: se pueden usar libremente,
            también en proyectos que se publiquen, citando a sus autores.
          </p>
        </div>
      </div>
      <div className="back-row">
        <button type="button" className="btn" onClick={onBack}>
          ← VOLVER
        </button>
      </div>
    </section>
  );
}

// ── Vista previa de carta (colección y mano) ────────────────────────────────

function PreviewOverlay({
  def,
  msg,
  closeLabel,
  showPlay,
  playDisabled,
  onClose,
  onPlay,
}: {
  def: CardDef;
  msg: string;
  closeLabel: string;
  showPlay: boolean;
  playDisabled?: boolean;
  onClose: () => void;
  onPlay?: () => void;
}) {
  return (
    <div
      className="overlay open"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="box">
        <CardFace def={def} size="big" />
        <p>{msg}</p>
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>
            {closeLabel}
          </button>
          {showPlay && (
            <button
              type="button"
              className="btn primary"
              disabled={playDisabled}
              onClick={onPlay}
            >
              JUGAR CARTA
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Colección ───────────────────────────────────────────────────────────────

function ColeccionScreen({ onBack }: { onBack: () => void }) {
  const [selected, setSelected] = useState<CardDef | null>(null);
  const sorted = [...CARDS].sort((a, b) => a.cost - b.cost);
  return (
    <section id="coleccion" className="screen page active">
      <h2>Colección de leyendas (40)</h2>
      <div className="scroll">
        <div id="coleccion-grid">
          {sorted.map((def) => (
            <CardFace
              key={def.id}
              def={def}
              size="mid"
              interactive
              onTap={() => {
                audio.sfx("select");
                setSelected(def);
              }}
            />
          ))}
        </div>
      </div>
      <div className="back-row">
        <button type="button" className="btn" onClick={onBack}>
          ← VOLVER
        </button>
      </div>
      {selected && (
        <PreviewOverlay
          def={selected}
          msg=""
          closeLabel="Cerrar"
          showPlay={false}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}

// ── Historial ───────────────────────────────────────────────────────────────
// Partidas jugadas, ganadas y perdidas (totales del perfil, que incluyen
// las de antes de existir el historial) y el detalle de cada partida
// guardada: fecha, dificultad, turnos, duración, vida final, cartas y daño.

type Historial = ApiResponse<typeof api, "getHistorial">;
type MatchRecord = Historial["matches"][number];
type HistorialFilter = "all" | "win" | "loss" | "draw";

const RESULT_LABEL: Record<MatchRecord["result"], string> = {
  win: "🏆 Victoria",
  loss: "💀 Derrota",
  draw: "🤝 Empate",
};

function formatMatchDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) return "—";
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return `${minutes}:${String(seconds).padStart(2, "0")}`;
  const hours = Math.floor(minutes / 60);
  return `${hours}:${String(minutes % 60).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function HistorialScreen({ profile, onBack }: { profile: Profile; onBack: () => void }) {
  const [filter, setFilter] = useState<HistorialFilter>("all");
  const historialQuery = useQuery({
    queryKey: ["historial"],
    queryFn: () => api.getHistorial({}),
  });
  const data = historialQuery.data;
  const matches = data?.matches ?? [];
  const shown = filter === "all" ? matches : matches.filter((m) => m.result === filter);
  const winRate =
    data && data.played > 0 ? Math.round((data.wins / data.played) * 100) : null;
  const streak = (() => {
    const first = matches[0];
    if (!first || first.result === "draw") return null;
    let count = 0;
    for (const m of matches) {
      if (m.result !== first.result) break;
      count += 1;
    }
    return count >= 2 ? { result: first.result, count } : null;
  })();
  // Los contadores de los filtros cuentan las partidas con detalle que
  // se ven en la lista; los totales históricos van en el resumen de arriba.
  const filters: { id: HistorialFilter; label: string; count: number }[] = data
    ? [
        { id: "all", label: "Todas", count: matches.length },
        { id: "win", label: "Ganadas", count: matches.filter((m) => m.result === "win").length },
        {
          id: "loss",
          label: "Perdidas",
          count: matches.filter((m) => m.result === "loss").length,
        },
        { id: "draw", label: "Empates", count: matches.filter((m) => m.result === "draw").length },
      ]
    : [];

  return (
    <section id="historial" className="screen page active">
      <h2>Historial</h2>
      <div className="scroll">
        {historialQuery.isPending ? (
          <div className="panel historial-empty">
            <p>Cargando tu historial…</p>
          </div>
        ) : historialQuery.isError || !data ? (
          <div className="panel historial-empty">
            <p>No se ha podido cargar el historial.</p>
            <button
              type="button"
              className="btn"
              onClick={() => void historialQuery.refetch()}
            >
              REINTENTAR
            </button>
          </div>
        ) : (
          <>
            <div className="panel historial-summary">
              <div className="historial-stats">
                <div>
                  <b>{data.played}</b>
                  <span>Jugadas</span>
                </div>
                <div className="win">
                  <b>{data.wins}</b>
                  <span>Ganadas</span>
                </div>
                <div className="loss">
                  <b>{data.losses}</b>
                  <span>Perdidas</span>
                </div>
                <div>
                  <b>{data.draws}</b>
                  <span>Empates</span>
                </div>
              </div>
              <p className="historial-rate">
                {data.played === 0
                  ? "Todavía no has jugado ninguna partida."
                  : `Victorias: ${winRate} % de tus partidas.`}
                {streak
                  ? ` Racha actual: ${streak.count} ${
                      streak.result === "win" ? "victorias" : "derrotas"
                    } seguidas.`
                  : ""}
              </p>
            </div>

            {data.detailedCount > 0 && (
              <div
                className="historial-filters"
                role="group"
                aria-label="Filtrar partidas del historial"
              >
                {filters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`historial-chip${filter === f.id ? " selected" : ""}`}
                    aria-pressed={filter === f.id}
                    onClick={() => {
                      audio.sfx("select");
                      setFilter(f.id);
                    }}
                  >
                    {f.label} · {f.count}
                  </button>
                ))}
              </div>
            )}

            {data.detailedCount === 0 ? (
              <div className="panel historial-empty">
                <p>
                  {data.played > 0
                    ? "Tus partidas anteriores cuentan en los totales de arriba, pero no tienen detalle guardado. La próxima que juegues aparecerá aquí con todos sus detalles."
                    : "Juega tu primera partida y aquí quedará guardada con todos sus detalles: fecha, dificultad, turnos, duración, vida final, cartas jugadas y daño."}
                </p>
              </div>
            ) : shown.length === 0 ? (
              <div className="panel historial-empty">
                <p>
                  {filter === "win"
                    ? "Todavía no tienes partidas ganadas en el historial."
                    : filter === "loss"
                      ? "Todavía no tienes partidas perdidas en el historial."
                      : "Todavía no tienes empates en el historial."}
                </p>
              </div>
            ) : (
              <div className="historial-list">
                {shown.map((m) => (
                  <article
                    key={m.id}
                    className={`match-entry ${m.result}`}
                    aria-label={`${RESULT_LABEL[m.result]}${m.surrendered ? " por rendición" : ""}, ${formatMatchDate(m.playedAt)}, dificultad ${DIFFICULTIES[m.difficulty].name}`}
                  >
                    <div className="match-head">
                      <span className={`match-badge ${m.result}`}>
                        {RESULT_LABEL[m.result]}
                        {m.surrendered ? " · Rendición" : ""}
                      </span>
                      <span className="match-date">{formatMatchDate(m.playedAt)}</span>
                    </div>
                    <p className="match-sub">
                      Dificultad {DIFFICULTIES[m.difficulty].name} · {m.turns}{" "}
                      {m.turns === 1 ? "turno" : "turnos"} · Duración{" "}
                      {formatDuration(m.durationSeconds)}
                    </p>
                    <div className="match-details">
                      <div>
                        <span>Vida final</span>
                        <b>
                          {profile.name} {m.playerHp} ❤ · Rival {m.enemyHp} ❤
                        </b>
                      </div>
                      <div>
                        <span>Cartas jugadas</span>
                        <b>
                          Tú {m.cardsPlayed} · Rival {m.enemyCardsPlayed}
                        </b>
                      </div>
                      <div>
                        <span>Daño al rival</span>
                        <b>{m.damageDealt}</b>
                      </div>
                      <div>
                        <span>Daño recibido</span>
                        <b>{m.damageTaken}</b>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {data.detailedCount > 0 && data.detailedCount < data.played && (
              <p className="historial-note">
                Tus partidas anteriores a este historial cuentan en los totales, pero no
                tienen detalle guardado.
              </p>
            )}
            {data.detailedCount > matches.length && (
              <p className="historial-note">
                Se muestran las últimas {matches.length} partidas con detalle.
              </p>
            )}
          </>
        )}
      </div>
      <div className="back-row">
        <button type="button" className="btn" onClick={onBack}>
          ← VOLVER
        </button>
      </div>
    </section>
  );
}

// ── Perfil ──────────────────────────────────────────────────────────────────
// Se edita sobre un borrador: nada cambia hasta pulsar GUARDAR, y VOLVER
// descarta los cambios. Al guardar queda en el servidor, para siempre.

function PerfilScreen({ profile, onBack }: { profile: Profile; onBack: () => void }) {
  const queryClient = useQueryClient();
  const [draftName, setDraftName] = useState(profile.name);
  const [draftPhoto, setDraftPhoto] = useState(() => avatarSrc(profile));
  const [draftAvatarId, setDraftAvatarId] = useState<string | null>(
    profile.avatarKind === "card" &&
      AVATARS.some((a) => a.id === profile.avatarCardId)
      ? profile.avatarCardId
      : null,
  );
  const [pendingUpload, setPendingUpload] = useState<string | null>(null);
  const [avatarChanged, setAvatarChanged] = useState(false);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const applyProfile = (data: Profile) => queryClient.setQueryData(["profile"], data);

  const save = async () => {
    const name = draftName.trim().replace(/\s+/g, " ");
    if (!name) {
      setMsg("Escribe un nombre para poder guardarlo.");
      audio.sfx("error");
      return;
    }
    setSaving(true);
    try {
      let data: Profile;
      if (pendingUpload) {
        data = await api.uploadAvatar({ dataBase64: pendingUpload, contentType: "image/jpeg" });
        applyProfile(data);
        data = await api.saveProfile({ name });
      } else if (avatarChanged && draftAvatarId) {
        data = await api.saveProfile({ name, avatarKind: "card", avatarCardId: draftAvatarId });
      } else {
        data = await api.saveProfile({ name });
      }
      applyProfile(data);
      audio.sfx("play");
      onBack();
    } catch {
      setSaving(false);
      setMsg("No se ha podido guardar. Inténtalo otra vez.");
      audio.sfx("error");
    }
  };

  const onFile = (file: File) => {
    if (file.type && !file.type.startsWith("image/")) {
      setMsg("Eso no es una foto. Elige una imagen de tu galería.");
      audio.sfx("error");
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2;
        // En fotos verticales se recorta un poco más arriba, donde suele estar la cara.
        const sy = (img.naturalHeight - side) * 0.25;
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 320;
        const ctx2d = canvas.getContext("2d");
        if (!ctx2d) throw new Error("canvas");
        ctx2d.drawImage(img, sx, sy, side, side, 0, 0, 320, 320);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
        setDraftPhoto(dataUrl);
        setDraftAvatarId(null);
        setPendingUpload(dataUrl.split(",")[1] ?? null);
        setAvatarChanged(true);
        setMsg("Foto lista. Pulsa GUARDAR para usarla.");
        audio.sfx("draw");
      } catch {
        setMsg("No se ha podido usar esa foto. Prueba con otra.");
        audio.sfx("error");
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setMsg("No se ha podido abrir esa foto. Prueba con otra.");
      audio.sfx("error");
    };
    img.src = url;
  };

  return (
    <section id="perfil" className="screen page active">
      <h2>Mi perfil</h2>
      <div className="scroll">
        <div className="panel profile-panel">
          <button
            type="button"
            id="perfil-avatar-btn"
            aria-label="Cambiar tu foto de perfil desde tu galería"
            onClick={() => fileRef.current?.click()}
          >
            <img id="perfil-avatar" src={draftPhoto} alt="Tu foto de perfil" draggable={false} />
            <span className="camera-badge" aria-hidden="true">
              📷
            </span>
          </button>
          <button
            type="button"
            className="btn profile-upload"
            onClick={() => fileRef.current?.click()}
          >
            📷 SUBIR FOTO DE TU GALERÍA
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            aria-label="Elegir foto de perfil"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) onFile(file);
            }}
          />
          <p id="perfil-foto-msg" aria-live="polite">
            {msg}
          </p>
          <label className="field-label" htmlFor="perfil-nombre">
            TU NOMBRE
          </label>
          <input
            {...FIELDS.saveProfile.name}
            id="perfil-nombre"
            type="text"
            autoComplete="off"
            placeholder="Escribe tu nombre"
            aria-label="Tu nombre"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void save();
              } else if (e.key === "Escape") {
                onBack();
              }
            }}
          />
          <p className="field-hint">Así aparecerás en la partida.</p>
          <div className="field-label">O ELIGE UN AVATAR DE LEYENDA</div>
          <div id="avatar-grid">
            {AVATARS.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`avatar-option${draftAvatarId === a.id ? " selected" : ""}`}
                aria-pressed={draftAvatarId === a.id}
                aria-label={`Usar como foto de perfil a ${a.name}`}
                onClick={() => {
                  setDraftAvatarId(a.id);
                  setDraftPhoto(a.art);
                  setPendingUpload(null);
                  setAvatarChanged(true);
                  setMsg(`Avatar elegido: ${a.name}. Pulsa GUARDAR para usarlo.`);
                  audio.sfx("select");
                }}
              >
                <img src={a.art} alt="" draggable={false} />
                <span>{a.name}</span>
              </button>
            ))}
          </div>
          <div className="field-label">ASÍ SE VERÁ EN LA PARTIDA</div>
          <div className="hero-bar profile-preview">
            <img className="portrait" src={draftPhoto} alt="" draggable={false} />
            <div className="hero-info">
              <div className="hero-name">{draftName.trim() || "Tu nombre"}</div>
              <div className="hero-sub">
                <span>🃏 Mazo: 45</span>
                <span>✋ Mano: 4</span>
              </div>
            </div>
            <div className="hero-hp">30</div>
          </div>
          <p className="profile-session-note">
            Tu perfil se queda guardado aunque cierres el juego.
          </p>
        </div>
      </div>
      <div className="back-row profile-actions">
        <button
          type="button"
          className="btn"
          onClick={() => {
            audio.sfx("select");
            onBack();
          }}
        >
          ← VOLVER
        </button>
        <button type="button" className="btn primary" disabled={saving} onClick={() => void save()}>
          GUARDAR
        </button>
      </div>
    </section>
  );
}

// ── Partida ─────────────────────────────────────────────────────────────────

interface MatchStats {
  played: number;
  enemyPlayed: number;
  dmg: number;
  dmgTaken: number;
}

const freshStats = (): MatchStats => ({ played: 0, enemyPlayed: 0, dmg: 0, dmgTaken: 0 });

interface UndoEntry {
  state: GameState;
  name: string;
  cost: number;
  stats: MatchStats;
}

function GameScreen({
  profile,
  difficulty,
  profileLoaded,
  onTutorialSeen,
  onExit,
  onShowHistorial,
  onToggleMusic,
  onToggleSfx,
}: {
  profile: Profile;
  difficulty: Difficulty;
  profileLoaded: boolean;
  onTutorialSeen: () => void;
  onExit: () => void;
  onShowHistorial: () => void;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}) {
  const queryClient = useQueryClient();
  const diff = DIFFICULTIES[difficulty];
  const [state, setState] = useState<GameState>(() => newGame());
  const stateRef = useRef(state);
  // Solo el último movimiento ejecutado, tuyo o del rival, en corto.
  const [message, setMessage] = useState("");
  const [previewHand, setPreviewHand] = useState(-1);
  const [selectedAttacker, setSelectedAttacker] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [popUids, setPopUids] = useState<Set<number>>(new Set());
  const [lunge, setLunge] = useState<{ uid: number; style: CSSProperties } | null>(null);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [stats, setStats] = useState<MatchStats>(freshStats);
  const statsRef = useRef(stats);
  const startedAtRef = useRef(Date.now());
  const [surrendering, setSurrendering] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const tutorialDecided = useRef(false);
  const tutorialFirstRun = useRef(false);
  const [aiPlayCard, setAiPlayCard] = useState<CardDef | null>(null);
  const [banner, setBanner] = useState<{ text: string; key: number } | null>(null);
  const [endShown, setEndShown] = useState(false);

  const floaterId = useRef(0);
  const recorded = useRef(false);
  const alive = useRef(true);
  const handRef = useRef<HTMLDivElement>(null);
  const handHintDone = useRef(false);
  const [handHints, setHandHints] = useState({
    moreLeft: false,
    moreRight: false,
    showHint: false,
    centered: true,
  });
  const pointerDown = useRef<{ x: number; scrollLeft: number } | null>(null);
  const mouseDrag = useRef<{ x: number; scrollLeft: number } | null>(null);
  const dragged = useRef(false);

  const log = (msg: string) => setMessage(msg);

  const showBanner = (text: string) => {
    setBanner({ text, key: Date.now() });
    setTimeout(() => setBanner(null), 1150);
  };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  /* Primera partida: al entrar sale el tutorial guiado (se puede saltar).
     Se espera a que el perfil cargue para saber si ya se vio; si la
     conexión tarda demasiado, se decide con lo que haya. Al cerrarlo
     queda marcado en el perfil y no vuelve a salir solo. */
  useEffect(() => {
    if (tutorialDecided.current) return;
    const decide = () => {
      if (tutorialDecided.current) return;
      tutorialDecided.current = true;
      if (!profile.tutorialSeen) {
        tutorialFirstRun.current = true;
        setTutorialOpen(true);
      } else {
        showBanner("¡A luchar!");
      }
    };
    if (profileLoaded) {
      decide();
      return;
    }
    const t = setTimeout(decide, 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileLoaded]);

  const closeTutorial = () => {
    setTutorialOpen(false);
    if (!profile.tutorialSeen) onTutorialSeen();
    if (tutorialFirstRun.current) {
      tutorialFirstRun.current = false;
      showBanner("¡A luchar!");
    }
  };

  const record = useMutation({
    mutationFn: (args: Parameters<typeof api.recordResult>[0]) => api.recordResult(args),
    onSuccess: (data) => {
      queryClient.setQueryData(["profile"], data);
      void queryClient.invalidateQueries({ queryKey: ["historial"] });
    },
  });

  // Detalle que se guarda en el historial al terminar la partida.
  const recordArgs = (
    result: "win" | "loss" | "draw",
    surrendered = false,
  ): Parameters<typeof api.recordResult>[0] => ({
    result,
    difficulty,
    turns: stateRef.current.turn,
    cardsPlayed: statsRef.current.played,
    enemyCardsPlayed: statsRef.current.enemyPlayed,
    damageDealt: statsRef.current.dmg,
    damageTaken: statsRef.current.dmgTaken,
    playerHp: Math.max(0, stateRef.current.player.heroHp),
    enemyHp: Math.max(0, stateRef.current.enemy.heroHp),
    durationSeconds: Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000)),
    surrendered,
  });

  useEffect(() => {
    if (!state.winner || recorded.current) return;
    recorded.current = true;
    record.mutate(
      recordArgs(state.winner === "player" ? "win" : state.winner === "enemy" ? "loss" : "draw"),
    );
    const t = setTimeout(() => {
      setEndShown(true);
      audio.sfx(state.winner === "player" ? "victory" : "defeat");
    }, 650);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.winner]);

  // ── Mano deslizable: sombras en los bordes y aviso, como antes ───────────
  const updateHandHints = () => {
    const hand = handRef.current;
    if (!hand) return;
    const max = hand.scrollWidth - hand.clientWidth;
    if (hand.scrollLeft > 14) handHintDone.current = true;
    const next = {
      moreLeft: hand.scrollLeft > 6,
      moreRight: max > 6 && hand.scrollLeft < max - 6,
      showHint: !handHintDone.current && max > 6 && hand.scrollLeft <= 6,
      centered: hand.scrollWidth <= hand.clientWidth + 1,
    };
    setHandHints((prev) =>
      prev.moreLeft === next.moreLeft &&
      prev.moreRight === next.moreRight &&
      prev.showHint === next.showHint &&
      prev.centered === next.centered
        ? prev
        : next,
    );
  };

  useEffect(() => {
    const raf = requestAnimationFrame(updateHandHints);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.player.hand.length, state]);

  useEffect(() => {
    const hand = handRef.current;
    if (!hand) return;
    // Rueda del ratón sobre la mano: recorre las cartas.
    const onWheel = (ev: WheelEvent) => {
      if (hand.scrollWidth <= hand.clientWidth + 6) return;
      const delta = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
      if (!delta) return;
      ev.preventDefault();
      hand.scrollLeft += delta;
    };
    hand.addEventListener("wheel", onWheel, { passive: false });
    const onResize = () => updateHandHints();
    window.addEventListener("resize", onResize);
    return () => {
      hand.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Eventos del motor → números flotantes y sonidos. Sus mensajes de
  //    efectos no van al registro: ahí solo va el movimiento ejecutado. ───
  const processEvents = (events: GameEvent[], countDmg: boolean) => {
    const newFloaters: Floater[] = [];
    let dmg = 0;
    let dmgTaken = 0;
    for (const ev of events) {
      if (ev.type === "damage")
        newFloaters.push({ id: floaterId.current++, target: ev.uid, text: `-${ev.amount}`, cls: "" });
      else if (ev.type === "heal")
        newFloaters.push({ id: floaterId.current++, target: ev.uid, text: `+${ev.amount}`, cls: "heal" });
      else if (ev.type === "heroDamage") {
        newFloaters.push({
          id: floaterId.current++,
          target: ev.side === "player" ? "player-hero" : "enemy-hero",
          text: `-${ev.amount}`,
          cls: "",
        });
        if (countDmg && ev.side === "enemy") dmg += ev.amount;
        if (ev.side === "player") dmgTaken += ev.amount;
      } else if (ev.type === "heroHeal")
        newFloaters.push({
          id: floaterId.current++,
          target: ev.side === "player" ? "player-hero" : "enemy-hero",
          text: `+${ev.amount}`,
          cls: "heal",
        });
      else if (ev.type === "freeze") {
        newFloaters.push({ id: floaterId.current++, target: ev.uid, text: "❄", cls: "ice" });
        audio.sfx("freeze");
      } else if (ev.type === "death") audio.sfx("death");
      else if (ev.type === "shieldBreak") {
        audio.sfx("shield");
        newFloaters.push({ id: floaterId.current++, target: ev.uid, text: "🛡", cls: "small" });
      }
      else if (ev.type === "summon") {
        setPopUids((prev) => new Set(prev).add(ev.uid));
        setTimeout(
          () =>
            setPopUids((prev) => {
              const next = new Set(prev);
              next.delete(ev.uid);
              return next;
            }),
          450,
        );
      }
    }
    if (dmg > 0 || dmgTaken > 0) {
      statsRef.current = {
        ...statsRef.current,
        dmg: statsRef.current.dmg + dmg,
        dmgTaken: statsRef.current.dmgTaken + dmgTaken,
      };
      setStats(statsRef.current);
    }
    if (newFloaters.length > 0) {
      setFloaters((prev) => [...prev, ...newFloaters]);
      const ids = new Set(newFloaters.map((f) => f.id));
      setTimeout(() => setFloaters((prev) => prev.filter((f) => !ids.has(f.id))), 1050);
    }
  };

  const commit = (
    next: GameState,
    events: GameEvent[],
    moveMessage?: string,
    countDmg = false,
  ) => {
    stateRef.current = next;
    setState(next);
    processEvents(events, countDmg);
    if (moveMessage) log(moveMessage);
  };

  const myTurn = state.active === "player" && !busy && !state.winner;

  // ── Ataque con su embestida hacia el objetivo, como antes ────────────────
  const doAttack = async (side: Side, attackerUid: number, target: Target) => {
    const attacker = stateRef.current[side].board.find((m) => m.uid === attackerUid);
    if (!attacker) return;
    const atkName = (CARD_BY_ID[attacker.cardId] as CardDef).name;
    const atkValue = effAtk(stateRef.current, side, attacker);
    const foe: Side = side === "player" ? "enemy" : "player";
    const targetMinion =
      target.kind === "minion"
        ? stateRef.current[foe].board.find((m) => m.uid === target.uid)
        : undefined;
    const targetLabel =
      target.kind === "hero"
        ? foe === "player"
          ? `a ${profile.name}`
          : "al Señor de las Sombras"
        : targetMinion
          ? `a ${(CARD_BY_ID[targetMinion.cardId] as CardDef).name}`
          : "";
    const owner = side === "player" ? "Tu" : "Su";

    const el = document.querySelector(`.minion[data-uid="${attackerUid}"]`);
    const targetEl =
      target.kind === "minion"
        ? document.querySelector(`.minion[data-uid="${target.uid}"]`)
        : document.getElementById(foe === "player" ? "player-hero" : "enemy-hero");
    if (el && targetEl) {
      const a = el.getBoundingClientRect();
      const b = targetEl.getBoundingClientRect();
      const dx = b.left + b.width / 2 - (a.left + a.width / 2);
      const dy = b.top + b.height / 2 - (a.top + a.height / 2);
      setLunge({
        uid: attackerUid,
        style: {
          zIndex: 20,
          transition: "transform .16s ease-in",
          transform: `translate(${dx * 0.72}px,${dy * 0.72}px) scale(1.12)`,
        },
      });
      await sleep(175);
      setLunge({
        uid: attackerUid,
        style: { zIndex: 20, transition: "transform .2s ease-out", transform: "" },
      });
      await sleep(120);
      setLunge(null);
    }
    audio.sfx("hit");
    // Si el golpe no va a hacer daño (escudo o piel de piedra), el
    // registro lo dice: si no, parece que la carta no ha hecho nada.
    const targetShield = targetMinion?.shieldUp ?? false;
    const targetPiel = targetMinion?.keywords.includes("piel") ?? false;
    const next = cloneState(stateRef.current);
    const events: GameEvent[] = [];
    if (attack(next, side, attackerUid, target, events)) {
      let moveMessage: string;
      if (target.kind === "hero") {
        moveMessage = `${owner} ${atkName} golpea ${targetLabel} por ${atkValue}.`;
      } else {
        const dealt = events.reduce(
          (sum, ev) => (ev.type === "damage" && ev.uid === target.uid ? sum + ev.amount : sum),
          0,
        );
        const destroyed = !next[foe].board.some((m) => m.uid === target.uid);
        if (dealt > 0) {
          moveMessage =
            `${owner} ${atkName} ataca ${targetLabel} por ${dealt}` +
            (destroyed ? " y lo destruye." : ".");
        } else if (targetShield) {
          moveMessage = `${owner} ${atkName} ataca ${targetLabel}, pero su escudo absorbe el golpe.`;
        } else if (targetPiel) {
          moveMessage = `${owner} ${atkName} ataca ${targetLabel}, pero su piel de piedra absorbe el golpe.`;
        } else {
          moveMessage = `${owner} ${atkName} ataca ${targetLabel}.`;
        }
      }
      commit(next, events, moveMessage, side === "player");
    }
    await sleep(420);
  };

  // ── Jugar una carta de la mano ───────────────────────────────────────────
  const playFromPreview = async () => {
    if (previewHand < 0 || busy || state.active !== "player" || state.winner) return;
    const idx = previewHand;
    const cardId = state.player.hand[idx];
    const def = cardId ? CARD_BY_ID[cardId] : undefined;
    if (!def || def.cost > state.player.mana || state.player.board.length >= BOARD_LIMIT) return;
    setPreviewHand(-1);
    setSelectedAttacker(null);
    // La copia se hace ahora, antes de jugarla: si se hiciera dentro del
    // actualizador de estado, React podría ejecutarla ya con la carta jugada.
    const undoEntry: UndoEntry = {
      state: cloneState(stateRef.current),
      name: def.name,
      cost: def.cost,
      stats: { ...statsRef.current },
    };
    setUndoStack((prev) => [...prev, undoEntry]);
    setBusy(true);
    const next = cloneState(stateRef.current);
    const events: GameEvent[] = [];
    if (playCard(next, "player", idx, events)) {
      audio.sfx("play");
      statsRef.current = { ...statsRef.current, played: statsRef.current.played + 1 };
      setStats(statsRef.current);
      commit(next, events, `Invocas a ${def.name}.`, true);
      await sleep(320);
    }
    setBusy(false);
  };

  /* Retirar la última carta jugada: vuelve a la mano, se recupera el
     maná y se deshace su efecto. Al atacar o terminar el turno ya no. */
  const undoLastPlay = () => {
    if (!myTurn || undoStack.length === 0) return;
    const entry = undoStack[undoStack.length - 1] as UndoEntry;
    setUndoStack(undoStack.slice(0, -1));
    stateRef.current = entry.state;
    setState(entry.state);
    statsRef.current = entry.stats;
    setStats(entry.stats);
    setSelectedAttacker(null);
    setPreviewHand(-1);
    audio.sfx("draw");
    log(`Retiras a ${entry.name}.`);
  };

  // ── Toques en el tablero ─────────────────────────────────────────────────
  const tapOwnMinion = async (uid: number) => {
    if (!myTurn) return;
    const m = state.player.board.find((x) => x.uid === uid);
    if (!m) return;
    if (selectedAttacker === uid) {
      setSelectedAttacker(null);
      return;
    }
    if (canAttack(state, "player", m)) {
      setSelectedAttacker(uid);
      audio.sfx("select");
    } else {
      audio.sfx("error");
      const name = (CARD_BY_ID[m.cardId] as CardDef).name;
      if (m.frozen || m.thawed) log(`Tu ${name} está congelado.`);
      else if (m.justPlayed) log(`Tu ${name} duerme este turno.`);
      else if (effAtk(state, "player", m) <= 0) log(`Tu ${name} no tiene ataque.`);
      else log(`Tu ${name} ya ha atacado.`);
    }
  };

  const tapEnemyMinion = async (uid: number) => {
    if (!myTurn) return;
    const target = state.enemy.board.find((m) => m.uid === uid);
    if (!target) return;
    if (selectedAttacker === null) {
      audio.sfx("error");
      log("Toca primero tu monstruo en verde.");
      return;
    }
    const legal = legalTargets(state, "player");
    if (!legal.some((t) => t.kind === "minion" && t.uid === uid)) {
      audio.sfx("error");
      const taunt = state.enemy.board.find(
        (x) => x.keywords.includes("provocar") && !x.stealthUp,
      );
      if (target.stealthUp)
        log(`Su ${(CARD_BY_ID[target.cardId] as CardDef).name} está en sigilo.`);
      else if (taunt)
        log(`Debes atacar primero a su ${(CARD_BY_ID[taunt.cardId] as CardDef).name}.`);
      return;
    }
    const attackerUid = selectedAttacker;
    setSelectedAttacker(null);
    setUndoStack([]);
    setBusy(true);
    await doAttack("player", attackerUid, { kind: "minion", uid });
    setBusy(false);
  };

  const tapEnemyHero = async () => {
    if (!myTurn) return;
    if (selectedAttacker === null) {
      audio.sfx("error");
      log("Toca primero tu monstruo en verde.");
      return;
    }
    const taunt = state.enemy.board.find(
      (x) => x.keywords.includes("provocar") && !x.stealthUp,
    );
    if (taunt) {
      audio.sfx("error");
      log(`Debes atacar primero a su ${(CARD_BY_ID[taunt.cardId] as CardDef).name}.`);
      return;
    }
    const attackerUid = selectedAttacker;
    setSelectedAttacker(null);
    setUndoStack([]);
    setBusy(true);
    await doAttack("player", attackerUid, { kind: "hero" });
    setBusy(false);
  };

  // ── Turno del rival, como antes ──────────────────────────────────────────
  const aiTurn = async () => {
    setBusy(true);
    setSelectedAttacker(null);
    showBanner("Turno rival");
    await sleep(950);
    if (!alive.current) return;

    // 1) Jugar cartas: la más cara que pueda pagar, repetir. Cuanto menor
    //    la dificultad, más a menudo elige una al azar y más a menudo se
    //    guarda las cartas pudiendo jugarlas.
    let guard = 0;
    while (!stateRef.current.winner && guard++ < 8) {
      const ai = stateRef.current.enemy;
      const affordable: number[] = [];
      ai.hand.forEach((cardId, i) => {
        const def = CARD_BY_ID[cardId];
        if (def && def.cost <= ai.mana && ai.board.length < BOARD_LIMIT) affordable.push(i);
      });
      if (affordable.length === 0) break;
      if (Math.random() < diff.holdCardChance) {
        await sleep(500);
        break;
      }
      let best: number;
      if (Math.random() < diff.playRandomChance) {
        best = affordable[Math.floor(Math.random() * affordable.length)] as number;
      } else {
        best = affordable[0] as number;
        for (const i of affordable) {
          const a = CARD_BY_ID[ai.hand[i] as string];
          const b = CARD_BY_ID[ai.hand[best] as string];
          if (a && b && a.cost > b.cost) best = i;
        }
      }
      const def = CARD_BY_ID[ai.hand[best] as string] as CardDef;
      setAiPlayCard(def);
      await sleep(900);
      if (!alive.current) return;
      setAiPlayCard(null);
      const next = cloneState(stateRef.current);
      const events: GameEvent[] = [];
      if (playCard(next, "enemy", best, events)) {
        audio.sfx("play");
        statsRef.current = {
          ...statsRef.current,
          enemyPlayed: statsRef.current.enemyPlayed + 1,
        };
        setStats(statsRef.current);
        commit(next, events, `Rival invoca a ${def.name}.`);
      }
      await sleep(320);
      if (!alive.current) return;
    }

    // 2) Atacar con cada monstruo listo.
    const attackers = stateRef.current.enemy.board
      .filter((m) => canAttack(stateRef.current, "enemy", m))
      .map((m) => m.uid);
    for (const uid of attackers) {
      if (!alive.current || stateRef.current.winner) break;
      const m = stateRef.current.enemy.board.find((x) => x.uid === uid);
      if (!m || !canAttack(stateRef.current, "enemy", m)) continue;
      if (Math.random() < diff.skipAttackChance) {
        await sleep(450);
        continue;
      }
      // Con Furia ataca dos veces: se reelige objetivo en cada golpe.
      while (alive.current && !stateRef.current.winner) {
        const current = stateRef.current.enemy.board.find((x) => x.uid === uid);
        if (!current || !canAttack(stateRef.current, "enemy", current)) break;
        const cur = stateRef.current;
        const attacker = cur.enemy.board.find((x) => x.uid === uid);
        if (!attacker) break;
        const me = cur.player;
        const taunts = me.board.filter((x) => x.keywords.includes("provocar") && !x.stealthUp);
        let target: Target = { kind: "hero" };
        if (taunts.length > 0) {
          const sorted = [...taunts].sort((x, y) =>
            Math.random() < diff.attackMistakeChance ? y.hp - x.hp : x.hp - y.hp,
          );
          target = { kind: "minion", uid: (sorted[0] as (typeof taunts)[number]).uid };
        } else if (Math.random() < diff.attackMistakeChance) {
          const attackable = me.board.filter((x) => !x.stealthUp);
          if (attackable.length > 0 && Math.random() >= 0.25)
            target = {
              kind: "minion",
              uid: (attackable[Math.floor(Math.random() * attackable.length)] as (typeof attackable)[number]).uid,
            };
        } else {
          const readyDamage = cur.enemy.board
            .filter((x) => canAttack(cur, "enemy", x))
            .reduce((s, x) => s + effAtk(cur, "enemy", x) * x.attacksLeft, 0);
          if (readyDamage < me.heroHp) {
            let bestScore = 0;
            for (const t of me.board) {
              if (t.stealthUp) continue;
              const atk = effAtk(cur, "enemy", attacker);
              const dealt = Math.max(0, atk - (t.keywords.includes("piel") ? 1 : 0));
              const kills = dealt >= t.hp || (attacker.keywords.includes("veneno") && dealt > 0);
              const incoming =
                Math.max(0, effAtk(cur, "player", t) - (attacker.keywords.includes("piel") ? 1 : 0)) +
                (t.keywords.includes("castigo")
                  ? Math.max(0, 2 - (attacker.keywords.includes("piel") ? 1 : 0))
                  : 0);
              const survives =
                attacker.shieldUp ||
                (incoming < attacker.hp && !(t.keywords.includes("veneno") && incoming > 0));
              let score = 0;
              const tAtk = effAtk(cur, "player", t);
              if (kills && survives) score = tAtk * 2 + t.hp;
              else if (kills && tAtk >= 5) score = tAtk + 2;
              else if (kills && attacker.hp <= 2 && tAtk >= 3) score = tAtk;
              if (score > bestScore) {
                bestScore = score;
                target = { kind: "minion", uid: t.uid };
              }
            }
            if (bestScore < 4) target = { kind: "hero" };
          }
        }
        await doAttack("enemy", uid, target);
        await sleep(260);
      }
    }
    if (!alive.current) return;
    if (stateRef.current.winner) {
      setBusy(false);
      return;
    }
    // 3) Turno del jugador.
    const next = cloneState(stateRef.current);
    const events: GameEvent[] = [];
    startTurn(next, "player", events);
    commit(next, events);
    setBusy(false);
    if (!stateRef.current.winner) {
      showBanner("Tu turno");
      audio.sfx("turn");
    }
  };

  const endPlayerTurn = async () => {
    if (!myTurn) return;
    audio.sfx("select");
    setSelectedAttacker(null);
    setPreviewHand(-1);
    setUndoStack([]);
    const next = cloneState(stateRef.current);
    const events: GameEvent[] = [];
    startTurn(next, "enemy", events);
    commit(next, events);
    if (!stateRef.current.winner) {
      log("Terminas turno.");
      await aiTurn();
    }
  };

  const rematch = () => {
    const fresh = newGame();
    stateRef.current = fresh;
    setState(fresh);
    setPreviewHand(-1);
    setSelectedAttacker(null);
    setBusy(false);
    setFloaters([]);
    setUndoStack([]);
    statsRef.current = freshStats();
    setStats(statsRef.current);
    startedAtRef.current = Date.now();
    recorded.current = false;
    setEndShown(false);
    handHintDone.current = false;
    if (handRef.current) handRef.current.scrollLeft = 0;
    audio.sfx("play");
    showBanner("¡A luchar!");
    log("");
  };

  // Rendirse cuenta como derrota y también queda en el historial.
  const surrender = async () => {
    if (surrendering) return;
    setSurrendering(true);
    setPauseOpen(false);
    if (!recorded.current && !stateRef.current.winner) {
      recorded.current = true;
      try {
        await record.mutateAsync(recordArgs("loss", true));
      } catch {
        // Si falla el guardado, se sale igual: rendirse no debe bloquear.
      }
    }
    onExit();
  };

  // ── Vista previa de la mano ──────────────────────────────────────────────
  const previewDef =
    previewHand >= 0 ? CARD_BY_ID[state.player.hand[previewHand] ?? ""] : undefined;
  const previewInfo = (() => {
    if (!previewDef) return { disabled: true, msg: "" };
    if (state.active !== "player" || busy)
      return { disabled: true, msg: "Espera a tu turno para jugarla, o retírala y elige otra." };
    if (state.player.board.length >= BOARD_LIMIT)
      return { disabled: true, msg: "Tu tablero está lleno (5 monstruos). Retírala y elige otra." };
    if (previewDef.cost > state.player.mana)
      return {
        disabled: true,
        msg: `Te falta maná: cuesta ${previewDef.cost} y tienes ${state.player.mana}. Retírala y elige otra.`,
      };
    return {
      disabled: false,
      msg: `Coste: ${previewDef.cost} de maná. ¿La invocas? Si no, retírala y elige otra.`,
    };
  })();

  const legalNow = selectedAttacker !== null ? legalTargets(state, "player") : [];
  const heroTargetable =
    selectedAttacker !== null &&
    !state.enemy.board.some((m) => m.keywords.includes("provocar") && !m.stealthUp);
  const canUndo = state.active === "player" && !busy && !state.winner && undoStack.length > 0;
  const lastUndo = undoStack[undoStack.length - 1];

  const openHandPreview = (i: number) => {
    // Si el dedo ha deslizado la mano, el toque no abre ninguna carta.
    const down = pointerDown.current;
    const hand = handRef.current;
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    if (down && hand && Math.abs(hand.scrollLeft - down.scrollLeft) > 8) return;
    if (state.winner) return;
    audio.sfx("select");
    setPreviewHand(i);
  };

  return (
    <>
      <section id="game" className="screen active">
        <div className="top-row">
          <button
            type="button"
            className="small-btn"
            onClick={() => {
              audio.sfx("select");
              setPauseOpen(true);
            }}
          >
            ☰ Menú
          </button>
          <span className="turn-tag">
            TURNO {state.turn} · {diff.label}
          </span>
          <div className="top-actions">
            <button
              type="button"
              id="btn-music-game"
              className={`small-btn music-toggle${profile.musicOn ? "" : " off"}`}
              aria-pressed={profile.musicOn}
              aria-label="Activar o quitar la música tenebrosa"
              onClick={onToggleMusic}
            >
              🎵
            </button>
            <button
              type="button"
              className="small-btn"
              aria-label="Activar o silenciar los efectos de sonido"
              onClick={onToggleSfx}
            >
              {profile.sfxOn ? "🔊" : "🔇"}
            </button>
          </div>
        </div>

        <HeroBar
          id="enemy-hero"
          enemy
          name="Señor de las Sombras"
          portraitSrc={ENEMY_ART}
          hp={state.enemy.heroHp}
          deckCount={state.enemy.deck.length}
          handCount={state.enemy.hand.length}
          mana={state.enemy.mana}
          maxMana={state.enemy.maxMana}
          targetable={heroTargetable}
          floaters={floaters}
          floaterTarget="enemy-hero"
          onTap={() => void tapEnemyHero()}
        />

        <div className="board" id="enemy-board">
          {state.enemy.board.length === 0 ? (
            <span className="empty-hint">El tablero enemigo está vacío… por ahora.</span>
          ) : (
            state.enemy.board.map((m) => (
              <MinionTile
                key={m.uid}
                state={state}
                side="enemy"
                minion={m}
                ready={false}
                selected={false}
                targetable={
                  selectedAttacker !== null &&
                  legalNow.some((t) => t.kind === "minion" && t.uid === m.uid)
                }
                pop={popUids.has(m.uid)}
                lungeStyle={lunge?.uid === m.uid ? lunge.style : undefined}
                floaters={floaters}
                onTap={() => void tapEnemyMinion(m.uid)}
              />
            ))
          )}
        </div>

        <div className="mid-bar">
          {message ? (
            <div id="log" aria-live="polite">
              {message}
            </div>
          ) : null}
          <button
            type="button"
            id="undo-play"
            className={canUndo ? "show" : ""}
            aria-label={
              lastUndo
                ? `Retirar ${lastUndo.name} y devolverla a tu mano para escoger otra carta`
                : "Retirar la última carta jugada y devolverla a tu mano"
            }
            title={lastUndo ? `Retirar ${lastUndo.name}` : undefined}
            onClick={undoLastPlay}
          >
            ↩ RETIRAR
            <br />
            CARTA
          </button>
          <button
            type="button"
            id="end-turn"
            disabled={!(state.active === "player" && !busy && !state.winner)}
            onClick={() => void endPlayerTurn()}
          >
            {state.winner ? (
              "FIN"
            ) : state.active === "player" ? (
              <>
                TERMINAR
                <br />
                TURNO
              </>
            ) : (
              <>
                TURNO
                <br />
                RIVAL…
              </>
            )}
          </button>
        </div>

        <div className="board" id="player-board">
          {state.player.board.length === 0 ? (
            <span className="empty-hint">Juega una carta de tu mano para invocar un monstruo.</span>
          ) : (
            state.player.board.map((m) => (
              <MinionTile
                key={m.uid}
                state={state}
                side="player"
                minion={m}
                ready={myTurn && canAttack(state, "player", m)}
                selected={selectedAttacker === m.uid}
                targetable={false}
                pop={popUids.has(m.uid)}
                lungeStyle={lunge?.uid === m.uid ? lunge.style : undefined}
                floaters={floaters}
                onTap={() => void tapOwnMinion(m.uid)}
              />
            ))
          )}
        </div>

        <HeroBar
          id="player-hero"
          name={profile.name}
          portraitSrc={avatarSrc(profile)}
          hp={state.player.heroHp}
          deckCount={state.player.deck.length}
          handCount={state.player.hand.length}
          mana={state.player.mana}
          maxMana={state.player.maxMana}
          floaters={floaters}
          floaterTarget="player-hero"
        />

        <div
          id="hand-wrap"
          className={`${handHints.moreLeft ? "more-left" : ""} ${handHints.moreRight ? "more-right" : ""}`.trim()}
        >
          <div id="hand-hint" className={handHints.showHint ? "show" : ""}>
            ↔ Desliza para ver tus cartas
          </div>
          <div
            id="hand"
            ref={handRef}
            className={handHints.centered ? "centered" : ""}
            aria-label="Tu mano de cartas. Desliza con el dedo para recorrerla."
            onScroll={updateHandHints}
            onPointerDown={(e) => {
              pointerDown.current = { x: e.clientX, scrollLeft: handRef.current?.scrollLeft ?? 0 };
              // Arrastrar con el ratón (en táctil manda el desplazamiento nativo).
              if (e.pointerType === "mouse") {
                mouseDrag.current = { x: e.clientX, scrollLeft: handRef.current?.scrollLeft ?? 0 };
                dragged.current = false;
              }
            }}
            onPointerMove={(e) => {
              const drag = mouseDrag.current;
              const hand = handRef.current;
              if (!drag || !hand || e.pointerType !== "mouse") return;
              const dx = e.clientX - drag.x;
              if (Math.abs(dx) > 6) dragged.current = true;
              if (dragged.current) hand.scrollLeft = drag.scrollLeft - dx;
            }}
            onPointerUp={() => {
              mouseDrag.current = null;
            }}
            onPointerCancel={() => {
              mouseDrag.current = null;
            }}
            onPointerLeave={() => {
              mouseDrag.current = null;
            }}
          >
            {state.player.hand.map((cardId, i) => {
              const def = CARD_BY_ID[cardId] as CardDef;
              const playable =
                state.active === "player" &&
                !busy &&
                !state.winner &&
                def.cost <= state.player.mana &&
                state.player.board.length < BOARD_LIMIT;
              return (
                <CardFace
                  key={`${cardId}-${i}`}
                  def={def}
                  size="small"
                  extraClass={`${playable ? "playable" : "unplayable"}${i === previewHand ? " selected" : ""}`}
                  interactive
                  onTap={() => openHandPreview(i)}
                />
              );
            })}
          </div>
        </div>
      </section>

      {previewDef && (
        <PreviewOverlay
          def={previewDef}
          msg={previewInfo.msg}
          closeLabel="↩ ELEGIR OTRA"
          showPlay
          playDisabled={previewInfo.disabled}
          onClose={() => setPreviewHand(-1)}
          onPlay={() => void playFromPreview()}
        />
      )}

      {aiPlayCard && (
        <div
          className="overlay open"
          style={{ pointerEvents: "none", background: "rgba(5,2,16,.45)" }}
        >
          <div className="box">
            <CardFace def={aiPlayCard} size="big" />
          </div>
        </div>
      )}

      {pauseOpen && (
        <div className="overlay open">
          <div className="box">
            <h2>Pausa</h2>
            <div className="row" style={{ flexDirection: "column", alignItems: "center" }}>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  audio.sfx("select");
                  setPauseOpen(false);
                }}
              >
                SEGUIR JUGANDO
              </button>
              <button
                type="button"
                className="btn"
                disabled={!myTurn}
                onClick={() => {
                  audio.sfx("select");
                  setPauseOpen(false);
                  setTutorialOpen(true);
                }}
              >
                🎓 VER TUTORIAL
              </button>
              <MusicPill profile={profile} onToggleMusic={onToggleMusic} />
              <button
                type="button"
                className="btn"
                disabled={surrendering}
                onClick={() => void surrender()}
              >
                RENDIRSE Y SALIR
              </button>
            </div>
          </div>
        </div>
      )}

      {state.winner && endShown && (
        <div className="overlay open">
          <div className="box">
            <h2>
              {state.winner === "player"
                ? "🏆 ¡VICTORIA!"
                : state.winner === "enemy"
                  ? "💀 DERROTA"
                  : "💀 EMPATE"}
            </h2>
            <p>
              {(state.winner === "player"
                ? `El Señor de las Sombras se desvanece entre la niebla. La noche es tuya, ${profile.name}.`
                : state.winner === "enemy"
                  ? "Las sombras te han vencido esta vez… La revancha te espera."
                  : "Ambos caéis a la vez. Las sombras no tienen dueño esta noche.") +
                ` Dificultad: ${diff.name}.`}
            </p>
            <div className="stats">
              <div>
                <b>{state.turn}</b>
                <span>Turnos</span>
              </div>
              <div>
                <b>{stats.played}</b>
                <span>Cartas jugadas</span>
              </div>
              <div>
                <b>{stats.dmg}</b>
                <span>Daño al rival</span>
              </div>
            </div>
            <div className="row end-row">
              <button type="button" className="btn" onClick={onExit}>
                MENÚ
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  audio.sfx("select");
                  onShowHistorial();
                }}
              >
                📜 HISTORIAL
              </button>
              <button type="button" className="btn primary" onClick={rematch}>
                REVANCHA
              </button>
            </div>
          </div>
        </div>
      )}

      {banner && (
        <div id="banner" className="show" key={banner.key}>
          <span>{banner.text}</span>
        </div>
      )}

      {tutorialOpen && <TutorialOverlay playerName={profile.name} onClose={closeTutorial} />}
    </>
  );
}
