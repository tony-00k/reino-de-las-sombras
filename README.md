# Reino de las Sombras

Juego de cartas sobrenatural para móvil: duelo por turnos contra el
Señor de las Sombras con 40 leyendas como Drácula, La Llorona, los
zombies, Krampus, Fenrir, Lucifer o Cthulhu.

Autor: **Antonio Sánchez Arocas** ([@tony-00k](https://github.com/tony-00k) en GitHub).

## Cómo jugar

- Cada héroe empieza con **30 de vida** y **2 de maná**; el maná sube
  de uno en uno cada turno, hasta 10.
- Toca una carta de tu mano para invocarla si tienes maná suficiente.
  La mano se desplaza deslizando el dedo hacia los lados.
- Si te equivocas al elegir carta, puedes retirarla antes de atacar o
  terminar el turno y recuperas su maná.
- Para atacar, toca primero tu monstruo en verde y después el objetivo.
  Atacar a un monstruo solo le baja la vida a ese monstruo; para bajar
  la vida del rival hay que tocarle a él, arriba. Si tiene un monstruo
  con **Provocar**, primero hay que matar a ese.
- Cada carta explica su habilidad en su propio texto: Rapidez,
  Provocar, Escudo, Veneno, Robo de vida, Furia, Sigilo, Congelar y más.
- Gana quien deje al héroe rival a 0 de vida. Si los dos llegáis a 0 a
  la vez, la partida queda en empate.
- Hay tres dificultades (Fácil, Medio y Difícil; por defecto, Medio),
  música tenebrosa que se puede quitar, tutorial saltable al entrar en
  la primera partida, perfil con nombre y foto, e **Historial** con
  partidas jugadas, ganadas, perdidas y empatadas y el detalle de cada
  partida. Al entrar por primera vez, el nombre de usuario por defecto
  es «username» y se puede cambiar en el perfil.

## Cómo instalar el APK (Android)

1. Entra en la pestaña **Releases** de este repositorio y descarga el
   APK más reciente, por ejemplo `ReinoDeLasSombras-v1.7.apk`.
2. Ábrelo en el móvil y toca **Instalar**. Como no viene de Google
   Play, Android puede mostrar el aviso de Play Protect: toca
   **«Instalar de todas formas»** (no «Entendido», que cancela).
3. El juego funciona sin conexión. Solo usa internet al abrirse para
   comprobar si hay una versión nueva en este repositorio; si la hay,
   avisa dentro del juego con un botón para descargarla e instalarla
   encima, sin perder el perfil ni el historial.

Requiere Android 8 o superior.

## Actualizaciones

Cada versión nueva se publica como **Release** en este repositorio con
su APK adjunto, firmado siempre con la misma clave. La app instalada
consulta la última Release al abrirse y, si es más nueva que la
instalada, muestra el aviso de actualización. Android no permite
instalar sin que la persona lo acepte fuera de Google Play, así que
hay que tocar el botón y confirmar la instalación.

## Código

- `game-src/`: código del juego (interfaz, cartas, motor, IA, audio y
  tutorial).
- `standalone/`: piezas propias de la app Android (guardado local del
  perfil y del historial, fuentes locales y comprobador de
  actualizaciones).
- `android/`: manifiesto y actividad Android (WebView a pantalla
  completa).
- `prepare-game.py` y `build-apk.sh`: empaquetado del juego y
  compilación del APK sin Gradle.

Las ilustraciones de las cartas, las fuentes y los iconos son archivos
binarios que van dentro del APK de cada Release; no están en este
repositorio de código. La clave de firma del APK tampoco está ni debe
estar nunca en el repositorio.

## Licencia

© 2026 Antonio Sánchez Arocas. Este juego se distribuye bajo la licencia
**Creative Commons Atribución-NoComercial-CompartirIgual 4.0
Internacional (CC BY-NC-SA 4.0)**: puedes copiarlo, compartirlo y
adaptarlo gratis, citando a Antonio Sánchez Arocas como autor, sin fines comerciales
y compartiendo cualquier versión derivada con esta misma licencia.
Ver [LICENSE.txt](LICENSE.txt).

Créditos: juego, cartas y reglas de Antonio Sánchez Arocas; ilustraciones generadas
para este juego; música y efectos generados dentro del propio juego;
fuentes Cinzel y Alegreya Sans bajo licencia SIL Open Font License 1.1.
Las leyendas y criaturas del folclore pertenecen a la tradición
popular.
