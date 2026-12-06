package online.sowwanjo.pos.offline;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
  @Override public void onCreate(Bundle savedInstanceState) {
    registerPlugin(OfflineStoragePlugin.class);
    super.onCreate(savedInstanceState);
  }
}
