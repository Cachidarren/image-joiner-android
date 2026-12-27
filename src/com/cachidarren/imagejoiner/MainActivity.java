package com.cachidarren.imagejoiner;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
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
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/** Shows the Image Joiner page (assets/www) full screen, with native image picking, saving, sharing and copying. */
public class MainActivity extends Activity {
    private static final String HOST = "app.local";
    private static final String AUTHORITY = "com.cachidarren.imagejoiner.files";
    private static final int REQ_FILE = 41;
    private static final Map<String, String> TYPES = new HashMap<>();
    static {
        String[] t = {"html", "text/html", "js", "text/javascript", "mjs", "text/javascript", "css", "text/css", "json", "application/json",
            "png", "image/png", "jpg", "image/jpeg", "jpeg", "image/jpeg", "webp", "image/webp", "gif", "image/gif", "svg", "image/svg+xml",
            "woff2", "font/woff2", "woff", "font/woff", "ttf", "font/ttf", "txt", "text/plain"};
        for (int i = 0; i < t.length; i += 2) TYPES.put(t[i], t[i + 1]);
    }
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFFFFFFFF);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        web.addJavascriptInterface(new Bridge(), "AndroidJoiner");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("image/*");
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                pick.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try {
                    startActivityForResult(Intent.createChooser(pick, "Choose images"), REQ_FILE);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String path = u.getPath() == null || u.getPath().endsWith("/") ? (u.getPath() == null ? "/" : u.getPath()) + "index.html" : u.getPath();
                String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase();
                String type = TYPES.containsKey(ext) ? TYPES.get(ext) : "application/octet-stream";
                try {
                    return new WebResourceResponse(type, type.startsWith("text/") || ext.equals("json") || ext.equals("svg") ? "utf-8" : null, getAssets().open("www" + path));
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { /* nothing opens it */ }
                return true;
            }
        });
        setContentView(web);
        if (state != null) web.restoreState(state); else web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode != REQ_FILE) {
            super.onActivityResult(requestCode, resultCode, data);
            return;
        }
        if (fileCallback == null) return;
        Uri[] result = null;
        if (resultCode == RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null && clip.getItemCount() > 0) {
                result = new Uri[clip.getItemCount()];
                for (int i = 0; i < clip.getItemCount(); i++) result[i] = clip.getItemAt(i).getUri();
            } else if (data.getData() != null) {
                result = new Uri[] { data.getData() };
            }
        }
        fileCallback.onReceiveValue(result);
        fileCallback = null;
    }

    private static String safeMime(String mime) {
        return "image/jpeg".equals(mime) ? "image/jpeg" : "image/png";
    }

    private static String safeName(String name, String mime) {
        String n = name == null ? "" : name.replaceAll("[^A-Za-z0-9._-]", "_");
        if (n.isEmpty() || n.startsWith(".")) n = "image";
        String lower = n.toLowerCase();
        if (!(lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg"))) {
            n = n + ("image/jpeg".equals(mime) ? ".jpg" : ".png");
        }
        return n;
    }

    private static byte[] decode(String base64) {
        if (base64 == null || base64.isEmpty()) return null;
        try {
            return Base64.decode(base64, Base64.DEFAULT);
        } catch (Exception e) {
            return null;
        }
    }

    private File writeShared(String base64, String mime, String name) {
        byte[] bytes = decode(base64);
        if (bytes == null || bytes.length == 0) return null;
        try {
            File dir = new File(getCacheDir(), ImageProvider.DIR);
            if (!dir.exists() && !dir.mkdirs()) return null;
            File[] old = dir.listFiles();
            if (old != null) {
                long cutoff = System.currentTimeMillis() - 24L * 3600 * 1000;
                for (File f : old) if (f.isFile() && f.lastModified() < cutoff) f.delete();
            }
            File f = new File(dir, safeName(name, safeMime(mime)));
            FileOutputStream out = new FileOutputStream(f);
            try {
                out.write(bytes);
            } finally {
                out.close();
            }
            return f;
        } catch (Exception e) {
            return null;
        }
    }

    private class Bridge {
        @JavascriptInterface public String saveImage(String base64, String mime, String name) {
            byte[] bytes = decode(base64);
            if (bytes == null || bytes.length == 0) return null;
            String type = safeMime(mime);
            String fileName = safeName(name, type);
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
                values.put(MediaStore.Images.Media.MIME_TYPE, type);
                values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Image Joiner");
                values.put(MediaStore.Images.Media.IS_PENDING, 1);
                Uri item = null;
                OutputStream out = null;
                try {
                    item = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (item == null) return null;
                    out = getContentResolver().openOutputStream(item);
                    if (out == null) {
                        getContentResolver().delete(item, null, null);
                        return null;
                    }
                    out.write(bytes);
                    out.close();
                    out = null;
                    ContentValues done = new ContentValues();
                    done.put(MediaStore.Images.Media.IS_PENDING, 0);
                    getContentResolver().update(item, done, null, null);
                    return "Pictures/Image Joiner";
                } catch (Exception e) {
                    try { if (out != null) out.close(); } catch (Exception ignored) { }
                    try { if (item != null) getContentResolver().delete(item, null, null); } catch (Exception ignored) { }
                    return null;
                }
            }
            try {
                File dir = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
                if (dir == null) return null;
                if (!dir.exists() && !dir.mkdirs()) return null;
                File f = new File(dir, fileName);
                FileOutputStream out = new FileOutputStream(f);
                try {
                    out.write(bytes);
                } finally {
                    out.close();
                }
                return "this app's pictures folder";
            } catch (Exception e) {
                return null;
            }
        }

        @JavascriptInterface public boolean shareImage(String base64, String mime, String name) {
            final String type = safeMime(mime);
            File f = writeShared(base64, type, name);
            if (f == null) return false;
            final Uri uri = Uri.parse("content://" + AUTHORITY + "/" + Uri.encode(f.getName()));
            final String fileName = f.getName();
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent send = new Intent(Intent.ACTION_SEND);
                        send.setType(type);
                        send.putExtra(Intent.EXTRA_STREAM, uri);
                        send.putExtra(Intent.EXTRA_SUBJECT, fileName);
                        send.setClipData(ClipData.newUri(getContentResolver(), "Image", uri));
                        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(send, "Share image"));
                    } catch (Exception e) { /* nothing can receive it */ }
                }
            });
            return true;
        }

        @JavascriptInterface public boolean copyImage(String base64, String mime, String name) {
            File f = writeShared(base64, safeMime(mime), name);
            if (f == null) return false;
            final Uri uri = Uri.parse("content://" + AUTHORITY + "/" + Uri.encode(f.getName()));
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                        cm.setPrimaryClip(ClipData.newUri(getContentResolver(), "Image", uri));
                    } catch (Exception e) { /* clipboard unavailable */ }
                }
            });
            return true;
        }
    }

    @Override public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has) web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    @Override protected void onPause() { super.onPause(); web.onPause(); web.pauseTimers(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); web.resumeTimers(); }
    @Override protected void onDestroy() {
        if (fileCallback != null) {
            fileCallback.onReceiveValue(null);
            fileCallback = null;
        }
        web.destroy();
        super.onDestroy();
    }
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
