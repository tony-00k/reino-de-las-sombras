// Comprobador de actualizaciones desde GitHub.
//
// Al abrir el menú, el juego pregunta a la API pública de GitHub cuál es
// la última versión publicada en el repositorio de Antonio Sánchez Arocas
// (tony-00k/reino-de-las-sombras, pestaña Releases). Si esa versión es
// más nueva que la instalada (APP_VERSION), el menú muestra un aviso con
// un botón para descargar el APK nuevo e instalarlo encima, sin perder
// el perfil ni el Historial. Si no hay conexión o aún no hay ninguna
// versión publicada, no se muestra nada y el juego sigue como siempre.
//
// Al publicar una versión nueva hay que subir APP_VERSION aquí al mismo
// número que lleve la etiqueta de la Release (por ejemplo «v1.6») y el
// APK adjunto, para que los dispositivos con la versión anterior vean
// el aviso y los que ya la tengan no lo vean.

export const APP_VERSION = "1.7";

const LATEST_RELEASE_URL =
  "https://api.github.com/repos/tony-00k/reino-de-las-sombras/releases/latest";

export interface UpdateInfo {
  /** Versión nueva, sin la «v» de la etiqueta: por ejemplo «1.6». */
  version: string;
  /** Enlace directo al APK de esa versión (o a su página si no hay APK). */
  downloadUrl: string;
}

/** «v1.6» / «1.6.1» → [1, 6] / [1, 6, 1]; null si no parece una versión. */
function parseVersion(raw: string): number[] | null {
  const match = raw.trim().match(/^v?(\d+(?:\.\d+)*)$/i);
  if (!match?.[1]) return null;
  return match[1].split(".").map((part) => Number(part));
}

function isNewer(candidate: number[], current: number[]): boolean {
  const length = Math.max(candidate.length, current.length);
  for (let i = 0; i < length; i += 1) {
    const a = candidate[i] ?? 0;
    const b = current[i] ?? 0;
    if (a !== b) return a > b;
  }
  return false;
}

export async function checkForUpdate(): Promise<UpdateInfo | null> {
  try {
    const response = await fetch(LATEST_RELEASE_URL, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (typeof data !== "object" || data === null) return null;
    const release = data as {
      tag_name?: unknown;
      html_url?: unknown;
      assets?: unknown;
    };
    if (typeof release.tag_name !== "string") return null;
    const latest = parseVersion(release.tag_name);
    const current = parseVersion(APP_VERSION);
    if (!latest || !current || !isNewer(latest, current)) return null;

    let downloadUrl = typeof release.html_url === "string" ? release.html_url : "";
    if (Array.isArray(release.assets)) {
      for (const asset of release.assets) {
        if (typeof asset !== "object" || asset === null) continue;
        const { name, browser_download_url: url } = asset as {
          name?: unknown;
          browser_download_url?: unknown;
        };
        if (
          typeof name === "string" &&
          name.toLowerCase().endsWith(".apk") &&
          typeof url === "string"
        ) {
          downloadUrl = url;
          break;
        }
      }
    }
    if (!downloadUrl) return null;
    return { version: latest.join("."), downloadUrl };
  } catch {
    // Sin conexión o GitHub no responde: el juego sigue sin aviso.
    return null;
  }
}
