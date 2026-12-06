package online.sowwanjo.pos.offline;

import android.util.AtomicFile;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/** Crash-safe persistence for the shared SQLite engine; acknowledgement follows fsync. */
@CapacitorPlugin(name = "OfflineStorage")
public class OfflineStoragePlugin extends Plugin {
    private AtomicFile file() {
        return new AtomicFile(new File(getContext().getFilesDir(), "sowwan-store-v1.json"));
    }

    @PluginMethod
    public synchronized void load(PluginCall call) {
        try {
            AtomicFile storage = file();
            JSObject result = new JSObject();
            if (!storage.getBaseFile().exists() && !new File(storage.getBaseFile().getPath() + ".bak").exists()) {
                result.put("value", org.json.JSONObject.NULL);
            } else {
                result.put("value", new String(storage.readFully(), StandardCharsets.UTF_8));
            }
            call.resolve(result);
        } catch (Exception e) { call.reject("Unable to read local store. Preserve app data for recovery.", e); }
    }

    @PluginMethod
    public synchronized void save(PluginCall call) {
        String value = call.getString("value");
        if (value == null || value.length() > 150_000_000) { call.reject("Invalid database snapshot"); return; }
        AtomicFile storage = file();
        FileOutputStream stream = null;
        try {
            stream = storage.startWrite();
            stream.write(value.getBytes(StandardCharsets.UTF_8));
            stream.getFD().sync();
            storage.finishWrite(stream);
            call.resolve();
        } catch (Exception e) {
            if (stream != null) storage.failWrite(stream);
            call.reject("Local database commit failed", e);
        }
    }
}
