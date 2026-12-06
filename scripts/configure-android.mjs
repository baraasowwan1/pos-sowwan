import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
const directory = 'android/app/src/main/java/online/sowwanjo/pos/offline';
copyFileSync('native/android/OfflineStoragePlugin.java', `${directory}/OfflineStoragePlugin.java`);
writeFileSync(`${directory}/MainActivity.java`, `package online.sowwanjo.pos.offline;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
  @Override public void onCreate(Bundle savedInstanceState) {
    registerPlugin(OfflineStoragePlugin.class);
    super.onCreate(savedInstanceState);
  }
}
`);
const manifest = 'android/app/src/main/AndroidManifest.xml';
let source = readFileSync(manifest, 'utf8');
source = source.replace(/\s*<uses-permission android:name="android.permission.INTERNET"\s*\/>/g, '');
source = source.replace('android:allowBackup="true"', 'android:allowBackup="false"');
writeFileSync(manifest, source);
const gradle = 'android/app/build.gradle';
let build = readFileSync(gradle, 'utf8');
if (!build.includes('SOWWAN_RELEASE_STORE_FILE')) build += `
// A release build always requires the same persistent signing key.
android {
  signingConfigs {
    release {
      if (System.getenv("SOWWAN_RELEASE_STORE_FILE")) {
        storeFile file(System.getenv("SOWWAN_RELEASE_STORE_FILE"))
        storePassword System.getenv("SOWWAN_RELEASE_STORE_PASSWORD")
        keyAlias System.getenv("SOWWAN_RELEASE_KEY_ALIAS")
        keyPassword System.getenv("SOWWAN_RELEASE_KEY_PASSWORD")
      }
    }
  }
  buildTypes { release { signingConfig signingConfigs.release } }
}
tasks.configureEach { task ->
  if (task.name == "validateSigningRelease") {
    task.doFirst {
      if (!System.getenv("SOWWAN_RELEASE_STORE_FILE")) throw new GradleException("Persistent release signing key required")
    }
  }
}
`;
writeFileSync(gradle, build);
