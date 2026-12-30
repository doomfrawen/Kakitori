package app.kakitori;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final int REQ_NOTIFY = 7;
    private static final int REQ_STUDY_PACK = 8;
    private static final int MAX_STUDY_BYTES = 300_000;
    private WebView web;
    private LinearLayout root;
    private View topBar, bottomBar;
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile JapaneseSpeech speech;
    private volatile boolean resumed;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        boolean night = (getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;

        web = new WebView(this);
        web.setBackgroundColor(night ? PAPER_DARK : PAPER_LIGHT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " RenshuApp/2.0.5");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // Links to other sites (like script.new) open in the phone's browser.
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                if (("https".equals(scheme) || "http".equals(scheme))
                        && !"appassets.androidplatform.net".equals(uri.getHost())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) { }
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "KakitoriNative");
        setContentView(buildLayout());
        applyBars(night);
        listenForBack();
        Reminders.schedule(this); // re-arm in case the system cleared it
        web.loadDataWithBaseURL("https://appassets.androidplatform.net/renshu/",
                readAsset("index.html"), "text/html", "utf-8", null);
    }

    private static final int PAPER_LIGHT = 0xFFF8F8FC, SURFACE_LIGHT = 0xFFFFFFFF;
    private static final int PAPER_DARK = 0xFF161623, SURFACE_DARK = 0xFF212132;

    /**
     * The page fills the screen between two strips that sit under the status bar and the navigation bar.
     * From Android 15 apps always draw behind the system bars, so the strips take the bars' sizes
     * (and the keyboard's, when it is open) and carry the page's colors.
     */
    private View buildLayout() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        topBar = new View(this);
        bottomBar = new View(this);
        root.addView(topBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0));
        root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        root.addView(bottomBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0));
        if (Build.VERSION.SDK_INT >= 30) {
            Window w = getWindow();
            w.setDecorFitsSystemWindows(false);
            w.setStatusBarColor(Color.TRANSPARENT);
            w.setNavigationBarColor(Color.TRANSPARENT);
            w.setNavigationBarContrastEnforced(false);
            w.setStatusBarContrastEnforced(false);
            root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                    Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    Insets ime = in.getInsets(WindowInsets.Type.ime());
                    v.setPadding(bars.left, 0, bars.right, 0);
                    setHeight(topBar, bars.top);
                    setHeight(bottomBar, Math.max(bars.bottom, ime.bottom));
                    return WindowInsets.CONSUMED;
                }
            });
        }
        return root;
    }

    private static void setHeight(View v, int h) {
        ViewGroup.LayoutParams lp = v.getLayoutParams();
        if (lp.height != h) {
            lp.height = h;
            v.setLayoutParams(lp);
        }
    }

    /** Back first asks the page to close a panel or return to the Kana tab; otherwise the app goes to the background. */
    private void listenForBack() {
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    new OnBackInvokedCallback() {
                        @Override
                        public void onBackInvoked() {
                            handleBack();
                        }
                    });
        }
    }

    private void handleBack() {
        if (web == null) {
            moveTaskToBack(true);
            return;
        }
        web.evaluateJavascript("(window.renshuBack && window.renshuBack()) ? '1' : '0'",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if (!"\"1\"".equals(value)) moveTaskToBack(true);
                    }
                });
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != REQ_STUDY_PACK || result != RESULT_OK || data == null || data.getData() == null) return;
        final Uri uri = data.getData();
        new Thread(() -> {
            String pack;
            try (InputStream input = getContentResolver().openInputStream(uri)) {
                if (input == null) throw new IllegalArgumentException("Missing file");
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                for (int n; (n = input.read(buffer)) != -1;) {
                    if (output.size() + n > MAX_STUDY_BYTES) throw new IllegalArgumentException("Large file");
                    output.write(buffer, 0, n);
                }
                pack = new String(output.toByteArray(), StandardCharsets.UTF_8);
            } catch (Exception ignored) {
                pack = "";
            }
            final String quoted = jsString(pack);
            runOnUiThread(() -> {
                if (!isFinishing() && !isDestroyed()) {
                    web.evaluateJavascript("if(window.kakitoriImportStudyPack) window.kakitoriImportStudyPack(" + quoted + ")", null);
                }
            });
        }, "Kakitori study pack").start();
    }

    private static String jsString(String text) {
        return JSONObject.quote(text)
                .replace(String.valueOf((char) 0x2028), "\\u2028")
                .replace(String.valueOf((char) 0x2029), "\\u2029");
    }

    private void voiceChanged() {
        if (web != null) web.evaluateJavascript("window.dispatchEvent(new Event('kakitori-voice'))", null);
    }

    /** WebView bridge calls run on a worker. Only the current session may update the page. */
    private final class JapaneseSpeech extends UtteranceProgressListener {
        final TextToSpeech engine;
        volatile boolean ready;
        private long serial;
        private String active, requestId;

        JapaneseSpeech() {
            // Some engines report failure synchronously, before the constructor returns.
            engine = new TextToSpeech(getApplicationContext(), status -> main.post(() -> init(status)));
        }

        private void init(int status) {
            if (speech != this) return;
            try {
                if (status == TextToSpeech.SUCCESS
                        && engine.setOnUtteranceProgressListener(this) == TextToSpeech.SUCCESS) {
                    ready = selectVoice();
                }
            } catch (RuntimeException ignored) { }
            voiceChanged();
        }

        private boolean selectVoice() {
            Set<Voice> voices = engine.getVoices();
            if (voices == null) return false;
            ArrayList<Voice> sorted = new ArrayList<>(voices);
            sorted.sort((a, b) -> Integer.compare(b.getQuality(), a.getQuality()));
            for (Voice v : sorted) {
                if (!"ja".equals(v.getLocale().getLanguage()) || v.isNetworkConnectionRequired()) continue;
                if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                if (engine.setVoice(v) == TextToSpeech.SUCCESS) return true;
            }
            return false;
        }

        // Queue the pause and second reading together so stop() cancels both.
        // Internal IDs are unique even when the page reuses a request ID.
        synchronized boolean play(String text, float rate, boolean repeat, String id) {
            if (speech != this || !resumed || !ready || text == null || text.trim().isEmpty()
                    || text.length() > TextToSpeech.getMaxSpeechInputLength()) return false;
            active = "ja-" + (++serial) + "-";
            requestId = id;
            try {
                if (queue(text, rate, repeat)) return true;
            } catch (RuntimeException ignored) { }
            // The caller handles false immediately. Ignore callbacks for a partial queue.
            stop();
            return false;
        }

        private boolean queue(String text, float rate, boolean repeat) {
            if (engine.setSpeechRate(rate) != TextToSpeech.SUCCESS) return false;
            String first = active + (repeat ? "first" : "last");
            if (engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, first) != TextToSpeech.SUCCESS) return false;
            if (!repeat) return true;
            if (engine.playSilentUtterance(240, TextToSpeech.QUEUE_ADD, active + "pause")
                    != TextToSpeech.SUCCESS) return false;
            return engine.speak(text, TextToSpeech.QUEUE_ADD, null, active + "last") == TextToSpeech.SUCCESS;
        }

        synchronized void stop() {
            active = null;
            requestId = null;
            try { engine.stop(); } catch (RuntimeException ignored) { }
        }

        @Override public void onStart(String id) { }
        @Override public void onDone(String id) {
            if (id == null || !id.endsWith("-last")) return;
            main.post(() -> {
                synchronized (this) {
                    if (active != null && id.startsWith(active)) {
                        active = null;
                        requestId = null;
                    }
                }
            });
        }

        @Override public void onError(String id) {
            main.post(() -> {
                synchronized (this) {
                    if (speech != this || !resumed || active == null || id == null || !id.startsWith(active)) return;
                    String failed = requestId;
                    stop();
                    ready = false;
                    if (web != null && failed != null) {
                        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('kakitori-speech-error',"
                                + "{detail:" + jsString(failed) + "}))", null);
                    }
                    voiceChanged();
                }
            });
        }
    }

    public class Bridge {
        /** Expose only the numbered, bundled pronunciation assets to the lesson. */
        @JavascriptInterface
        public String pronunciationClip(int number) {
            if (number < 1) return null;
            try (InputStream in = getAssets().open("speech/" + number + ".mp3")) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int count;
                while ((count = in.read(buffer)) > 0) bytes.write(buffer, 0, count);
                return Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP);
            } catch (java.io.IOException missing) {
                return null;
            }
        }

        /** A one-shot status check, with no audio focus, capture or background listener. */
        @JavascriptInterface
        public boolean isMusicPlaying() {
            try {
                AudioManager audio = getApplicationContext().getSystemService(AudioManager.class);
                if (audio == null) return false;
                boolean unclassified = false;
                List<AudioPlaybackConfiguration> players = audio.getActivePlaybackConfigurations();
                for (AudioPlaybackConfiguration player : players) {
                    AudioAttributes attr = player.getAudioAttributes();
                    int usage = attr.getUsage();
                    if (usage != AudioAttributes.USAGE_MEDIA && usage != AudioAttributes.USAGE_UNKNOWN) continue;
                    if (attr.getContentType() == AudioAttributes.CONTENT_TYPE_MUSIC) return true;
                    if (attr.getContentType() == AudioAttributes.CONTENT_TYPE_UNKNOWN) unclassified = true;
                }
                // Some players omit their content type, and some devices omit the player list.
                // Don't count explicitly labelled speech, movies, alarms or notifications.
                return (unclassified || players.isEmpty()) && audio.isMusicActive();
            } catch (RuntimeException unavailable) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean hasJapaneseVoice() {
            JapaneseSpeech current = speech;
            return current != null && current.ready;
        }

        @JavascriptInterface
        public boolean speakJapanese(String text) {
            return playJapanese(text, false, false, null);
        }

        @JavascriptInterface
        public boolean playJapanese(String text, boolean slow, boolean repeat, String requestId) {
            return playJapaneseAtRate(text, slow ? 0.60 : 0.85, repeat, requestId);
        }

        @JavascriptInterface
        public boolean playJapaneseAtRate(String text, double rate, boolean repeat, String requestId) {
            if (!Double.isFinite(rate)) return false;
            float speed = (float) Math.max(0.4, Math.min(1.0, rate));
            JapaneseSpeech current = speech;
            return current != null && current.play(text, speed, repeat, requestId);
        }

        @JavascriptInterface
        public void stopJapanese() {
            JapaneseSpeech current = speech;
            if (current != null) current.stop();
        }

        @JavascriptInterface
        public void openVoiceSettings() {
            runOnUiThread(() -> {
                for (String action : new String[]{TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA,
                        "com.android.settings.TTS_SETTINGS", Settings.ACTION_ACCESSIBILITY_SETTINGS}) {
                    try {
                        startActivity(new Intent(action));
                        releaseSpeech();
                        return;
                    } catch (RuntimeException ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void chooseStudyPack() {
            runOnUiThread(() -> {
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("*/*");
                try {
                    startActivityForResult(pick, REQ_STUDY_PACK);
                } catch (Exception ignored) {
                    web.evaluateJavascript("if(window.kakitoriImportStudyPack) window.kakitoriImportStudyPack('')", null);
                }
            });
        }

        @JavascriptInterface
        public String reminderState() {
            SharedPreferences p = Reminders.prefs(MainActivity.this);
            return "{\"on\":" + p.getBoolean("on", false)
                    + ",\"blocked\":" + !Reminders.canNotify(MainActivity.this)
                    + ",\"hour\":" + p.getInt("hour", 19)
                    + ",\"minute\":" + p.getInt("minute", 0) + "}";
        }

        /** Returns "scheduled", "off", "asking" (permission prompt shown) or "blocked". */
        @JavascriptInterface
        public String setReminder(boolean on, int hour, int minute) {
            Context c = MainActivity.this;
            SharedPreferences p = Reminders.prefs(c);
            p.edit().putInt("hour", Math.max(0, Math.min(23, hour))).putInt("minute", Math.max(0, Math.min(59, minute))).apply();
            if (!on) {
                p.edit().putBoolean("on", false).apply();
                Reminders.schedule(c);
                return "off";
            }
            if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Reminders.POST) != PackageManager.PERMISSION_GRANTED) {
                boolean asked = p.getBoolean("asked", false);
                if (!asked || shouldShowRequestPermissionRationale(Reminders.POST)) {
                    p.edit().putBoolean("asked", true).apply();
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            requestPermissions(new String[]{Reminders.POST}, REQ_NOTIFY);
                        }
                    });
                    return "asking";
                }
                p.edit().putBoolean("on", false).apply();
                return "blocked";
            }
            if (!Reminders.canNotify(c)) {
                p.edit().putBoolean("on", false).apply();
                return "blocked";
            }
            p.edit().putBoolean("on", true).apply();
            Reminders.schedule(c);
            return "scheduled";
        }

        /** practiced: the day last practiced, as the page writes it. dueJson: review times in ms. */
        @JavascriptInterface
        public void setStudyState(String practiced, String dueJson) {
            Reminders.prefs(MainActivity.this).edit()
                    .putString("practiced", practiced == null ? "" : practiced)
                    .putString("due", dueJson == null ? "[]" : dueJson)
                    .apply();
        }

        @JavascriptInterface
        public String testReminder() {
            return Reminders.notifyNow(MainActivity.this, true) ? "sent" : "blocked";
        }

        /** The page sends the notification wording in the chosen language, so reminders match the app. */
        @JavascriptInterface
        public void setNotifyText(String title, String one, String many, String none, String channel) {
            Reminders.prefs(MainActivity.this).edit()
                    .putString("t_title", title).putString("t_one", one).putString("t_many", many)
                    .putString("t_none", none).putString("t_channel", channel).apply();
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
                    } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void setDark(final boolean dark) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    applyBars(dark);
                }
            });
        }
    }

    private void applyBars(boolean dark) {
        int paper = dark ? PAPER_DARK : PAPER_LIGHT;
        int surface = dark ? SURFACE_DARK : SURFACE_LIGHT;
        Window w = getWindow();
        if (root != null) {
            root.setBackgroundColor(paper);
            topBar.setBackgroundColor(paper);
            bottomBar.setBackgroundColor(surface);
        }
        if (web != null) web.setBackgroundColor(paper);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = w.getInsetsController();
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (c != null) c.setSystemBarsAppearance(dark ? 0 : light, light);
        } else {
            w.setStatusBarColor(paper);
            w.setNavigationBarColor(surface);
            View d = w.getDecorView();
            int lightFlags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            int flags = d.getSystemUiVisibility();
            d.setSystemUiVisibility(dark ? (flags & ~lightFlags) : (flags | lightFlags));
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_NOTIFY) return;
        boolean ok = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED && Reminders.canNotify(this);
        Reminders.prefs(this).edit().putBoolean("on", ok).apply();
        Reminders.schedule(this);
        if (web != null) {
            web.evaluateJavascript("window.kakitoriReminderResult && window.kakitoriReminderResult(" + ok + ")", null);
        }
    }

    /** Android 12 and older. Newer versions use the callback registered in listenForBack(). */
    @Override
    public void onBackPressed() {
        handleBack();
    }

    @Override
    protected void onPause() {
        resumed = false;
        if (speech != null) speech.stop();
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        if (web != null) web.onResume();
        // Recheck installed voices on return from the speech settings screen.
        if (speech == null || !speech.ready) {
            releaseSpeech();
            try {
                speech = new JapaneseSpeech();
            } catch (RuntimeException ignored) {
                voiceChanged();
            }
        }
    }

    private void releaseSpeech() {
        JapaneseSpeech old = speech;
        speech = null;
        if (old != null) {
            old.stop();
            old.engine.shutdown();
        }
    }

    @Override
    protected void onDestroy() {
        releaseSpeech();
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private String readAsset(String name) {
        InputStream in = null;
        try {
            in = getAssets().open(name);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } catch (Exception e) {
            return "<p style='font:16px sans-serif;padding:24px'>Couldn't load the app files. Try reinstalling.</p>";
        } finally {
            if (in != null) {
                try { in.close(); } catch (Exception ignored) { }
            }
        }
    }
}
