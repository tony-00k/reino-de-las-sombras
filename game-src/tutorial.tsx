// Tutorial guiado de la primera partida: oscurece el tablero y deja en
// un foco dorado la zona de la que habla cada paso (el rival, tu mano,
// tu maná, el tablero, el botón de terminar turno). Se puede saltar en
// cualquier paso con «SALTAR»; al terminarlo o saltarlo queda marcado
// en el perfil y no vuelve a salir solo. Desde la pausa se puede repetir.

import { useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react";
import { CardFace } from "./components";
import { CARD_BY_ID, type CardDef } from "./game/cards";
import { audio } from "./game/audio";

interface TutorialStep {
  title: string;
  body: ReactNode;
  /** Selector de la zona del tablero que queda en el foco. Sin él, el
      paso va centrado sobre el tablero oscurecido. */
  target?: string;
  /** Carta de ejemplo que se enseña junto al texto. */
  exampleCardId?: string;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function buildSteps(playerName: string): TutorialStep[] {
  return [
    {
      title: "Tu objetivo",
      target: "#enemy-hero",
      body: (
        <>
          <p>
            ¡Bienvenido, <b>{playerName}</b>! Este es el <b>Señor de las Sombras</b>, tu rival.
          </p>
          <p>
            Gana quien deje la vida del héroe rival a <b>0</b>. Los dos empezáis con{" "}
            <b>30 de vida</b>: es el orbe rojo de la derecha.
          </p>
        </>
      ),
    },
    {
      title: "Tu mano de cartas",
      target: "#hand-wrap",
      body: (
        <>
          <p>Estas son tus cartas. Cada una lleva tres números:</p>
          <ul className="tutorial-gems">
            <li>
              <span className="tutorial-gem cost">1</span> azul: el <b>maná</b> que cuesta jugarla
            </li>
            <li>
              <span className="tutorial-gem atk">2</span> dorado: su <b>ataque</b>
            </li>
            <li>
              <span className="tutorial-gem hp">1</span> rojo: su <b>vida</b>
            </li>
          </ul>
          <p>
            Toca una carta para verla en grande y pulsa <b>JUGAR CARTA</b>. Si tienes muchas,
            desliza la mano con el dedo para verlas todas.
          </p>
        </>
      ),
    },
    {
      title: "El maná",
      target: "#player-hero",
      body: (
        <>
          <p>
            Aquí estás tú. Los cristales azules son tu <b>maná</b>: empiezas con <b>2</b> y en
            cada turno ganas <b>1 cristal más</b> (hasta 10) y se te rellena. También robas 1
            carta por turno.
          </p>
          <p>
            Al principio solo podrás jugar cartas baratas; las leyendas caras llegan cuando
            tengas más maná. Tu vida es el orbe rojo: <b>30</b>.
          </p>
        </>
      ),
    },
    {
      title: "Invocar monstruos",
      target: "#player-board",
      body: (
        <>
          <p>
            Al jugar una carta, tu monstruo entra en <b>tu tablero</b> (la zona verde). Puedes
            tener hasta <b>5 monstruos</b>.
          </p>
          <p>
            Recién invocado <b>duerme un turno</b> 💤 y ataca a partir del siguiente, salvo los
            de <b className="kw">Rapidez</b>, que atacan en cuanto entran.
          </p>
        </>
      ),
    },
    {
      title: "Atacar a un monstruo",
      target: "#enemy-board",
      body: (
        <>
          <p>
            Cuando tu monstruo <b>brille en verde</b>, está listo: tócalo y luego toca un
            monstruo enemigo para atacarle.
          </p>
          <p>
            Los dos monstruos se hacen daño <b>a la vez</b>: el tuyo también recibe el ataque
            del rival. Si su vida llega a 0, muere.
          </p>
          <p>
            Ojo: así solo bajas la vida de <b>ese monstruo</b>, no la del Señor de las Sombras.
          </p>
        </>
      ),
    },
    {
      title: "Bajar la vida al rival",
      target: "#enemy-hero",
      body: (
        <>
          <p>
            Para bajarle la vida al <b>Señor de las Sombras</b>, toca primero tu monstruo{" "}
            <b>en verde</b> y después tócale <b>a él</b>, arriba, en su barra con el orbe rojo
            de <b>30</b>.
          </p>
          <p>
            Su vida bajará según el <b>ataque</b> de tu monstruo. Si matas a sus monstruos pero
            no le atacas a él, seguirá con 30.
          </p>
          <p>
            Eso sí: si tiene un monstruo con <b className="kw">Provocar</b>, primero tienes que
            matar a ese; hasta entonces no podrás tocar al rival.
          </p>
        </>
      ),
    },
    {
      title: "Las habilidades",
      exampleCardId: "frankenstein",
      body: (
        <>
          <p>
            Cada carta explica su habilidad en su texto. La más importante:{" "}
            <b className="kw">Provocar</b> obliga a atacar primero a ese monstruo antes que al
            héroe o a los demás.
          </p>
          <p>
            Hay más: <b className="kw">Escudo</b> ignora el primer daño,{" "}
            <b className="kw">Veneno</b> destruye a quien dañe,{" "}
            <b className="kw">Robo de vida</b> te cura… Todas están en <b>CÓMO JUGAR</b>, en el
            menú.
          </p>
        </>
      ),
    },
    {
      title: "Terminar tu turno",
      target: "#end-turn",
      body: (
        <>
          <p>
            Cuando ya no puedas o no quieras hacer más, pulsa <b>TERMINAR TURNO</b> y jugará el
            Señor de las Sombras.
          </p>
          <p>
            ¿Te equivocas de carta? Antes de atacar, <b>↩ RETIRAR CARTA</b> la devuelve a tu
            mano y recuperas su maná.
          </p>
          <p>
            Eso es todo, <b>{playerName}</b>. ¡A luchar! ⚔️
          </p>
        </>
      ),
    },
  ];
}

export function TutorialOverlay({
  playerName,
  onClose,
}: {
  playerName: string;
  /** Se llama al terminar el tutorial o al saltarlo. */
  onClose: () => void;
}) {
  const steps = buildSteps(playerName);
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const current = steps[step] as TutorialStep;
  const isLast = step === steps.length - 1;

  // Mide la zona en foco antes de pintar y al girar o cambiar el tamaño.
  useLayoutEffect(() => {
    const measure = () => {
      if (!current.target) {
        setRect(null);
        return;
      }
      const el = document.querySelector(current.target);
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      const pad = 5;
      setRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: r.height + pad * 2,
      });
    };
    measure();
    const settle = setTimeout(measure, 380);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      clearTimeout(settle);
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [current.target]);

  const next = () => {
    if (isLast) {
      audio.sfx("play");
      onClose();
    } else {
      audio.sfx("select");
      setStep(step + 1);
    }
  };
  const back = () => {
    if (step === 0) return;
    audio.sfx("select");
    setStep(step - 1);
  };
  const skip = () => {
    audio.sfx("select");
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") skip();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, isLast]);

  // La tarjeta del paso va bajo la zona en foco si esta está arriba, y
  // encima si está abajo, para no taparla nunca.
  const vh = window.innerHeight;
  let cardStyle: CSSProperties;
  if (!rect) {
    cardStyle = { top: "50%", transform: "translate(-50%, -50%)", maxHeight: "calc(100dvh - 32px)" };
  } else if (rect.top + rect.height / 2 < vh / 2) {
    const top = rect.top + rect.height + 14;
    cardStyle = { top, transform: "translateX(-50%)", maxHeight: Math.max(180, vh - top - 14) };
  } else {
    const bottom = vh - rect.top + 14;
    cardStyle = {
      bottom,
      transform: "translateX(-50%)",
      maxHeight: Math.max(180, vh - bottom - 14),
    };
  }

  const example = current.exampleCardId
    ? (CARD_BY_ID[current.exampleCardId] as CardDef | undefined)
    : undefined;

  return (
    <div
      className="tutorial"
      role="dialog"
      aria-modal="true"
      aria-label={`Tutorial: paso ${step + 1} de ${steps.length}, ${current.title}`}
    >
      {rect ? (
        <div
          className="tutorial-spot"
          aria-hidden="true"
          style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
        />
      ) : (
        <div className="tutorial-dim" aria-hidden="true" />
      )}
      <div className="tutorial-card" style={cardStyle} key={step}>
        <div className="tutorial-head">
          <span className="tutorial-count">
            TUTORIAL · {step + 1}/{steps.length}
          </span>
          <button
            type="button"
            className="tutorial-skip"
            aria-label="Saltar el tutorial y jugar la partida"
            onClick={skip}
          >
            SALTAR ✕
          </button>
        </div>
        <div className="tutorial-progress" aria-hidden="true">
          <span style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
        <h2>{current.title}</h2>
        <div className={example ? "tutorial-body with-card" : "tutorial-body"}>
          {example && <CardFace def={example} size="small" />}
          <div>{current.body}</div>
        </div>
        <div className="tutorial-btns">
          {step > 0 ? (
            <button type="button" className="btn tutorial-back" onClick={back}>
              ← ATRÁS
            </button>
          ) : (
            <span className="tutorial-back-spacer" aria-hidden="true" />
          )}
          <button type="button" className="btn primary tutorial-next" autoFocus onClick={next}>
            {isLast ? "¡A LUCHAR! ⚔️" : "SIGUIENTE →"}
          </button>
        </div>
      </div>
    </div>
  );
}
