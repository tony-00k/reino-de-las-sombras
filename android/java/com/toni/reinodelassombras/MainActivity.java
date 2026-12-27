package com.toni.reinodelassombras;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Reino de las Sombras como aplicación Android: el juego completo
 * (index.html + assets) va dentro del APK y se sirve a la WebView
 * como https://appassets.androidplatform.net/, para que funcionen
 * fetch(), localStorage (perfil, dificultad, tutorial e historial
 * guardados en la propia app) y la subida de foto de avatar.
 * Funciona sin conexión; los datos de la app son aparte de los del
 * Space de Muse.
 */
public class MainActivity extends Activity {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String START_URL =
            "https://" + HOST + "/index.html?v=1.6";
    private static final int FILE_CHOOSER_REQUEST = 1001;

    // Al salir de la app dejando la aplicación abierta (inicio, otra
    // app, pantalla bloqueada) la música y los efectos deben dejar
    // de sonar, y al volver la música se reanuda solo si estaba
    // puesta. El juego ya lo hace al ocultarse la página; esto es el
    // refuerzo del lado Android: se registran los AudioContext que
    // cree el juego y se suspenden en onPause, reanudando en
    // onResume solo los que estaban sonando.
    private static final String AUDIO_HOOK_JS =
            "<script>(function(){try{"
            + "if(window.__rsAudioHook)return;"
            + "window.__rsAudioHook=true;window.__rsCtxs=[];"
            + "var Orig=window.AudioContext||window.webkitAudioContext;"
            + "if(!Orig)return;"
            + "function Wrapped(){"
            + "var args=[].slice.call(arguments);"
            + "var c=new (Function.prototype.bind.apply("
            + "Orig,[null].concat(args)))();"
            + "window.__rsCtxs.push(c);return c;}"
            + "Wrapped.prototype=Orig.prototype;"
            + "window.AudioContext=Wrapped;"
            + "try{window.webkitAudioContext=Wrapped;}catch(e){}"
            + "}catch(e){}})();</script>";
    private static final String PAUSE_AUDIO_JS =
            "(function(){try{window.__rsWasRunning=[];"
            + "(window.__rsCtxs||[]).forEach(function(c,i){try{"
            + "if(c.state==='running'){"
            + "window.__rsWasRunning.push(i);c.suspend();}"
            + "}catch(e){}});}catch(e){}})();";
    private static final String RESUME_AUDIO_JS =
            "(function(){try{"
            + "var idx=window.__rsWasRunning||[];"
            + "window.__rsWasRunning=[];"
            + "idx.forEach(function(i){try{"
            + "var c=(window.__rsCtxs||[])[i];"
            + "if(c&&c.state==='suspended')c.resume();"
            + "}catch(e){}});}catch(e){}})();";

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        webView = new WebView(this);
        webView.setBackgroundColor(0xFF12081F);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setUserAgentString(s.getUserAgentString() + " ReinoSombrasApp/1.6");
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(true);

        webView.addJavascriptInterface(new ExitBridge(), "Android");
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onCloseWindow(WebView window) {
                exitTotally();
            }

            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog,
                    boolean isUserGesture, android.os.Message resultMsg) {
                return false;
            }

            // Foto de avatar desde la galería del móvil.
            @Override
            public boolean onShowFileChooser(WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                Intent intent = params.createIntent();
                try {
                    startActivityForResult(intent, FILE_CHOOSER_REQUEST);
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
                return true;
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(
                    WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (url == null || !HOST.equals(url.getHost())) {
                    return null; // red normal (fuentes externas, etc.)
                }
                String path = url.getPath();
                if (path == null || path.equals("/") || path.isEmpty()) {
                    path = "/index.html";
                }
                String assetPath = path.startsWith("/")
                        ? path.substring(1) : path;
                // Rutas de la app web sin archivo: servir el juego.
                if (!assetPath.contains(".")) {
                    assetPath = "index.html";
                }
                try {
                    InputStream in = getAssets().open(assetPath);
                    if ("index.html".equals(assetPath)) {
                        // Registro de AudioContext antes de que cargue
                        // el juego, para poder callar la música y los
                        // efectos al pasar la app a segundo plano.
                        String html = new String(readAll(in),
                                StandardCharsets.UTF_8);
                        if (html.contains("</head>")) {
                            html = html.replace("</head>",
                                    AUDIO_HOOK_JS + "</head>");
                        } else {
                            html = AUDIO_HOOK_JS + html;
                        }
                        in = new ByteArrayInputStream(html.getBytes(
                                StandardCharsets.UTF_8));
                    }
                    Map<String, String> headers = new HashMap<>();
                    headers.put("Cache-Control", "no-cache");
                    headers.put("Access-Control-Allow-Origin", "*");
                    return new WebResourceResponse(mimeType(assetPath),
                            "UTF-8", 200, "OK", headers, in);
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "UTF-8",
                            404, "Not Found",
                            new HashMap<String, String>(), null);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(
                    WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (url != null && HOST.equals(url.getHost())) {
                    return false;
                }
                if (url != null && ("http".equals(url.getScheme())
                        || "https".equals(url.getScheme()))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url));
                    } catch (Exception ignored) {
                    }
                    return true;
                }
                return false;
            }
        });

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
        hideSystemBars();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode,
            Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQUEST
                && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null
                    && data.getData() != null) {
                results = new Uri[]{data.getData()};
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    private void exitTotally() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    finishAndRemoveTask();
                } catch (Exception ignored) {
                    try {
                        finish();
                    } catch (Exception ignored2) {
                    }
                }
            }
        });
    }

    public class ExitBridge {
        @JavascriptInterface
        public void exitApp() {
            exitTotally();
        }

        @JavascriptInterface
        public void closeApp() {
            exitTotally();
        }
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int read;
        while ((read = in.read(buffer)) != -1) {
            out.write(buffer, 0, read);
        }
        in.close();
        return out.toByteArray();
    }

    private static String mimeType(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs"))
            return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".gif")) return "image/gif";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".ttf")) return "font/ttf";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".ogg")) return "audio/ogg";
        if (p.endsWith(".wav")) return "audio/wav";
        return "application/octet-stream";
    }

    private void hideSystemBars() {
        View decor = getWindow().getDecorView();
        int flags = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE;
        if (decor.getSystemUiVisibility() != flags) {
            decor.setSystemUiVisibility(flags);
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        hideSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemBars();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onPause() {
        // Salir de la app dejando la aplicación abierta (inicio, otra
        // app, pantalla bloqueada): primero se suspende el audio que
        // esté sonando y después se pausa la WebView y sus
        // temporizadores, para que ni la música ni los efectos
        // sigan sonando en segundo plano.
        if (webView != null) {
            final WebView wv = webView;
            try {
                wv.evaluateJavascript(PAUSE_AUDIO_JS,
                        new ValueCallback<String>() {
                            @Override
                            public void onReceiveValue(String value) {
                                try {
                                    wv.onPause();
                                } catch (Exception ignored) {
                                }
                                try {
                                    wv.pauseTimers();
                                } catch (Exception ignored) {
                                }
                            }
                        });
            } catch (Exception e) {
                try {
                    wv.onPause();
                } catch (Exception ignored) {
                }
            }
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            try {
                webView.resumeTimers();
            } catch (Exception ignored) {
            }
            webView.onResume();
            // Solo se reanuda el audio que estaba sonando al salir;
            // si la música estaba quitada, no suena.
            try {
                webView.evaluateJavascript(RESUME_AUDIO_JS, null);
            } catch (Exception ignored) {
            }
        }
        hideSystemBars();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
