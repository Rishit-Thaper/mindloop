package com.mindloop.app;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppBlockerPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        routeIfRequested(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        routeIfRequested(intent);
    }

    private void routeIfRequested(Intent intent) {
        if (intent == null) return;
        String route = intent.getStringExtra("open_route");
        if (route != null && !route.isEmpty() && getBridge() != null && getBridge().getWebView() != null) {
            final String target = route;
            getBridge().getWebView().post(() ->
                getBridge().getWebView().evaluateJavascript(
                    "window.location.hash = '" + target.replace("'", "") + "';",
                    null
                )
            );
        }
    }
}
