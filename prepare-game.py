#!/usr/bin/env python3
"""Empaqueta el juego vigente del Space para el APK.

Copia client/src del Space `reino-de-las-sombras` a .src/game-src/,
sustituye solo lo que depende del servidor de Muse (perfil e historial
pasan a guardarse en el móvil, ver standalone/api.ts; la entrada y las
fuentes son locales) y compila con Bun a .src/game/, que es lo que
build-apk.sh mete dentro del APK. Las cartas, la interfaz y las
reglas quedan tal cual están en el Space.
"""

import os
import shutil
import subprocess
import sys
from pathlib import Path

SRC_DIR = Path(__file__).resolve().parent
SPACE = Path.home() / "workspace/ts-spaces/reino-de-las-sombras"
GAME_SRC = SRC_DIR / "game-src"
GAME_OUT = SRC_DIR / "game"
STANDALONE = SRC_DIR / "standalone"


def fail(message: str) -> None:
    print(f"prepare-game: {message}", file=sys.stderr)
    sys.exit(1)


def replace_once(path: Path, old: str, new: str) -> None:
    text = path.read_text(encoding="utf-8")
    if old not in text:
        fail(f"no se encontró en {path.name} el texto a adaptar:\n{old[:200]}")
    path.write_text(text.replace(old, new, 1), encoding="utf-8")


def main() -> None:
    if not (SPACE / "client/src/App.tsx").is_file():
        fail(f"no se encuentra el juego en {SPACE}")

    # 1) Copia fresca del juego vigente.
    shutil.rmtree(GAME_SRC, ignore_errors=True)
    shutil.copytree(SPACE / "client/src", GAME_SRC)

    # 2) Piezas propias de la app: guardado local, entrada y fuentes.
    shutil.copy2(STANDALONE / "api.ts", GAME_SRC / "api.ts")
    shutil.copy2(STANDALONE / "main.tsx", GAME_SRC / "main.tsx")
    shutil.copy2(STANDALONE / "fonts.css", GAME_SRC / "fonts.css")
    shutil.copytree(STANDALONE / "fonts", GAME_SRC / "fonts")

    # 3) App.tsx: fuera la macro de campos del servidor (el límite del
    #    nombre queda igual: 24 caracteres) y botón atrás del móvil
    #    navegando entre pantallas como los botones VOLVER.
    app = GAME_SRC / "App.tsx"
    replace_once(
        app,
        'import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };\n'
        'import type { Actions } from "../../server/src/actions";\n'
        "\n"
        "const FIELDS = actionFields<typeof Actions>();\n",
        "// En la app no hay servidor: el límite del nombre es el mismo (24).\n"
        "const FIELDS = { saveProfile: { name: { maxLength: 24, required: true } } };\n",
    )
    replace_once(
        app,
        '  const [screen, setScreen] = useState<Screen>("menu");\n',
        '  const [screen, setScreenState] = useState<Screen>("menu");\n'
        "  // Botón atrás del móvil: vuelve a la pantalla anterior igual que\n"
        "  // los botones VOLVER, y en el menú sale de la app.\n"
        '  const screenRef = useRef<Screen>("menu");\n'
        "  const setScreen = (next: Screen) => {\n"
        "    const current = screenRef.current;\n"
        "    if (next === current) return;\n"
        '    if (next === "menu") {\n'
        "      window.history.back();\n"
        "      return;\n"
        "    }\n"
        "    screenRef.current = next;\n"
        '    if (current === "game" && next === "historial") {\n'
        '      window.history.replaceState({ screen: next }, "");\n'
        "    } else {\n"
        '      window.history.pushState({ screen: next }, "");\n'
        "    }\n"
        "    setScreenState(next);\n"
        "  };\n"
        "  useEffect(() => {\n"
        '    window.history.replaceState({ screen: "menu" }, "");\n'
        "    const onPopState = (event: PopStateEvent) => {\n"
        '      const next = (event.state as { screen?: Screen } | null)?.screen ?? "menu";\n'
        "      screenRef.current = next;\n"
        "      setScreenState(next);\n"
        "    };\n"
        '    window.addEventListener("popstate", onPopState);\n'
        '    return () => window.removeEventListener("popstate", onPopState);\n'
        "  }, []);\n",
    )

    # 3b) Versión instalada en la app: el comprobador de
    #     actualizaciones compara contra la última Release de GitHub.
    #     Subir este número en cada entrega, igual que el manifiesto.
    update_ts = GAME_SRC / "game" / "update.ts"
    if update_ts.is_file():
        import re as _re
        text = update_ts.read_text(encoding="utf-8")
        text, count = _re.subn(
            r'(APP_VERSION\s*=\s*")[^"]+(")',
            r"\g<1>1.7\g<2>",
            text,
            count=1,
        )
        if count != 1:
            fail("no se encontró APP_VERSION en game/update.ts")
        update_ts.write_text(text, encoding="utf-8")

    # 4) theme.css: las fuentes van dentro del APK, sin Google Fonts.
    theme = GAME_SRC / "theme.css"
    text = theme.read_text(encoding="utf-8")
    lines = [
        line
        for line in text.splitlines(keepends=True)
        if "fonts.googleapis.com" not in line
    ]
    if len(lines) == len(text.splitlines()):
        fail("no se encontró el @import de Google Fonts en theme.css")
    theme.write_text("".join(lines), encoding="utf-8")

    # 5) Compilar con Bun usando los paquetes ya instalados del Space.
    node_modules = GAME_SRC / "node_modules"
    if node_modules.is_symlink() or node_modules.exists():
        if node_modules.is_symlink():
            node_modules.unlink()
        else:
            shutil.rmtree(node_modules)
    node_modules.symlink_to(SPACE / "node_modules", target_is_directory=True)

    shutil.rmtree(GAME_OUT, ignore_errors=True)
    GAME_OUT.mkdir(parents=True)
    env = {**os.environ, "NODE_ENV": "production"}
    result = subprocess.run(
        [
            "bun",
            "build",
            str(GAME_SRC / "main.tsx"),
            "--outdir",
            str(GAME_OUT),
            "--target",
            "browser",
            "--minify",
            "--define",
            "process.env.NODE_ENV=\"production\"",
        ],
        env=env,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        print(result.stdout)
        print(result.stderr, file=sys.stderr)
        fail("Bun no pudo compilar el juego")

    shutil.copy2(STANDALONE / "index.html", GAME_OUT / "index.html")
    # Licencia legible dentro del APK (assets/LICENSE.txt).
    shutil.copy2(SRC_DIR / "LICENSE.txt", GAME_OUT / "LICENSE.txt")

    # Comprobaciones: nada de servidor ni de red en el paquete.
    bundle = (GAME_OUT / "main.js").read_text(encoding="utf-8", errors="ignore")
    css = (GAME_OUT / "main.css").read_text(encoding="utf-8", errors="ignore")
    for forbidden in ("fonts.googleapis.com", "fonts.gstatic.com"):
        if forbidden in bundle or forbidden in css:
            fail(f"el paquete sigue dependiendo de {forbidden}")
    if "/actions" in bundle:
        fail("el paquete sigue llamando a las acciones del servidor")
    assets = sorted(p.name for p in GAME_OUT.iterdir())
    print(f"Juego empaquetado en {GAME_OUT}: {len(assets)} archivos")
    for name in assets:
        size = (GAME_OUT / name).stat().st_size
        print(f"  {name} ({size // 1024} KB)")


if __name__ == "__main__":
    main()
