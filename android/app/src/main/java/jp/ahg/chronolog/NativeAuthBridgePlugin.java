package jp.ahg.chronolog;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NativeAuthBridge")
public class NativeAuthBridgePlugin extends Plugin {

    private String pendingAuthUrl = null;
    private String lastHandledUrl = null;

    @Override
    public void load() {
        super.load();
        if (getActivity() != null) {
            captureIntent(getActivity().getIntent());
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        captureIntent(intent);
    }

    private void captureIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        Uri data = intent.getData();
        if (Intent.ACTION_VIEW.equals(action) && data != null) {
            String url = data.toString();
            if (url.startsWith("jp.ahg.chronolog://")) {
                if (url.equals(lastHandledUrl)) {
                    return;
                }
                lastHandledUrl = url;
                pendingAuthUrl = url;

                JSObject payload = new JSObject();
                payload.put("url", url);
                notifyListeners("nativeAuthCallback", payload, true);
            }
        }
    }

    @PluginMethod
    public void openExternalBrowser(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.trim().isEmpty()) {
            call.reject("URL is required");
            return;
        }
        try {
            Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            browserIntent.addCategory(Intent.CATEGORY_BROWSABLE);
            browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(browserIntent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to open external browser: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void consumePendingAuthUrl(PluginCall call) {
        JSObject result = new JSObject();
        result.put("url", pendingAuthUrl);
        pendingAuthUrl = null;
        call.resolve(result);
    }
}
