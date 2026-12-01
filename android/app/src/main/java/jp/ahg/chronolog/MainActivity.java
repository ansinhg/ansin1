package jp.ahg.chronolog;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeAuthBridgePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
