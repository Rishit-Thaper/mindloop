package com.mindloop.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

public class BlockerOverlayActivity extends Activity {
    public static final String EXTRA_APP_NAME = "app_name";
    public static final String EXTRA_PACKAGE_NAME = "package_name";

    private int dp(int value) {
        return Math.round(
            TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
            )
        );
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        String appName = getIntent().getStringExtra(EXTRA_APP_NAME);
        if (appName == null || appName.isEmpty()) appName = "this app";

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#090909"));
        int pad = dp(28);
        root.setPadding(pad, pad, pad, pad);

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_mindloop_foreground);
        LinearLayout.LayoutParams logoLp = new LinearLayout.LayoutParams(dp(92), dp(92));
        logoLp.bottomMargin = dp(18);
        root.addView(logo, logoLp);

        TextView title = new TextView(this);
        title.setText("Opening " + appName + "?");
        title.setTextColor(Color.WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        TextView sub = new TextView(this);
        sub.setText("Stay sharp. Play one quick round on MindLoop or close " + appName + ".");
        sub.setTextColor(Color.parseColor("#A3A3A3"));
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        sub.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        subLp.topMargin = dp(10);
        subLp.bottomMargin = dp(32);
        root.addView(sub, subLp);

        Button playBtn = new Button(this);
        playBtn.setText("Play a game on MindLoop");
        playBtn.setAllCaps(false);
        playBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        playBtn.setTypeface(Typeface.DEFAULT_BOLD);
        playBtn.setTextColor(Color.parseColor("#090909"));
        GradientDrawable playBg = new GradientDrawable();
        playBg.setColor(Color.WHITE);
        playBg.setCornerRadius(dp(12));
        playBtn.setBackground(playBg);
        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(54)
        );
        btnLp.bottomMargin = dp(12);
        playBtn.setOnClickListener(v -> openMindLoopGame());
        root.addView(playBtn, btnLp);

        Button closeBtn = new Button(this);
        closeBtn.setText("Close " + appName);
        closeBtn.setAllCaps(false);
        closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        closeBtn.setTypeface(Typeface.DEFAULT_BOLD);
        closeBtn.setTextColor(Color.WHITE);
        GradientDrawable closeBg = new GradientDrawable();
        closeBg.setColor(Color.parseColor("#171717"));
        closeBg.setStroke(dp(1), Color.parseColor("#383838"));
        closeBg.setCornerRadius(dp(12));
        closeBtn.setBackground(closeBg);
        LinearLayout.LayoutParams closeLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(54)
        );
        closeBtn.setOnClickListener(v -> goHome());
        root.addView(closeBtn, closeLp);

        setContentView(root);
    }

    private void openMindLoopGame() {
        Intent intent = new Intent(this, MainActivity.class);
        intent.putExtra("open_route", "#/play");
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        startActivity(intent);
        finish();
    }

    private void goHome() {
        Intent home = new Intent(Intent.ACTION_MAIN);
        home.addCategory(Intent.CATEGORY_HOME);
        home.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(home);
        finish();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        // Only allow the two explicit choices: Play a game or Close the distracting app.
        goHome();
    }
}
