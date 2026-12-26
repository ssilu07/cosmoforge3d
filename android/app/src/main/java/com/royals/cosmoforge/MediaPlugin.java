package com.royals.cosmoforge;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Saves snapshots and video clips to the gallery and opens the Android share sheet. The WebView
 * supports neither file downloads nor navigator.share. Files arrive in base64 chunks so that long
 * recordings never have to cross the bridge in one piece.
 */
@CapacitorPlugin(name = "MediaPlugin")
public class MediaPlugin extends Plugin {

    private static final String ALBUM = "CosmoForge";

    private File outgoingDir() {
        return new File(getContext().getCacheDir(), "outgoing");
    }

    private File fileFor(PluginCall call) {
        String name = call.getString("filename");
        if (name == null || !name.matches("[A-Za-z0-9_-]+\\.[a-z0-9]+")) {
            return null;
        }
        return new File(outgoingDir(), name);
    }

    @PluginMethod
    public void begin(PluginCall call) {
        File file = fileFor(call);
        if (file == null) {
            call.reject("Invalid filename");
            return;
        }
        File dir = outgoingDir();
        // Earlier files are only needed while their share sheet is open
        File[] old = dir.listFiles();
        if (old != null) {
            for (File f : old) f.delete();
        }
        try {
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cannot create cache folder");
            new FileOutputStream(file).close();
            call.resolve();
        } catch (IOException e) {
            call.reject("Could not prepare the file", e);
        }
    }

    @PluginMethod
    public void append(PluginCall call) {
        File file = fileFor(call);
        String data = call.getString("data");
        if (file == null || data == null || !file.exists()) {
            call.reject("Nothing to append to");
            return;
        }
        try (FileOutputStream out = new FileOutputStream(file, true)) {
            out.write(Base64.decode(data, Base64.DEFAULT));
            call.resolve();
        } catch (IOException | IllegalArgumentException e) {
            call.reject("Could not write the file", e);
        }
    }

    /** Copies the file to the gallery. Before Android 10 that needs a permission, so share instead. */
    @PluginMethod
    public void save(PluginCall call) {
        File file = fileFor(call);
        String mimeType = call.getString("mimeType", "image/png");
        if (file == null || !file.exists()) {
            call.reject("File not found");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            openShareSheet(call, file, mimeType, null);
            return;
        }

        boolean isVideo = mimeType.startsWith("video/");
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, file.getName());
        values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
        values.put(
            MediaStore.MediaColumns.RELATIVE_PATH,
            (isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES) + "/" + ALBUM
        );
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);

        Uri uri = null;
        try {
            uri = resolver.insert(
                isVideo
                    ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                    : MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                values
            );
            if (uri == null) throw new IOException("Gallery refused the file");
            try (InputStream in = new FileInputStream(file); OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) throw new IOException("Gallery refused the file");
                byte[] buffer = new byte[64 * 1024];
                int read;
                while ((read = in.read(buffer)) > 0) out.write(buffer, 0, read);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(uri, done, null, null);
            file.delete();

            JSObject ret = new JSObject();
            ret.put("result", "saved");
            call.resolve(ret);
        } catch (Exception e) {
            if (uri != null) resolver.delete(uri, null, null);
            call.reject("Could not save to the gallery", e);
        }
    }

    /** Opens the share sheet with text and, when a filename is given, the prepared file. */
    @PluginMethod
    public void share(PluginCall call) {
        File file = fileFor(call);
        if (call.getString("filename") != null && (file == null || !file.exists())) {
            call.reject("File not found");
            return;
        }
        openShareSheet(call, file, call.getString("mimeType", "text/plain"), call.getString("text"));
    }

    private void openShareSheet(PluginCall call, File file, String mimeType, String text) {
        try {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(file != null ? mimeType : "text/plain");
            if (text != null) send.putExtra(Intent.EXTRA_TEXT, text);
            if (file != null) {
                Uri uri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    file
                );
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.setClipData(android.content.ClipData.newRawUri(null, uri));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }
            Intent chooser = Intent.createChooser(send, "CosmoForge");
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);

            JSObject ret = new JSObject();
            ret.put("result", "shared");
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not open the share sheet", e);
        }
    }
}
