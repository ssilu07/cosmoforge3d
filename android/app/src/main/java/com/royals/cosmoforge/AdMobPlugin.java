package com.royals.cosmoforge;

import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import androidx.annotation.NonNull;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;

/**
 * Native Capacitor plugin for Google AdMob (Banner, Interstitial, Rewarded).
 * Uses official Google test IDs from strings.xml by default until replaced.
 */
@CapacitorPlugin(name = "AdMobPlugin")
public class AdMobPlugin extends Plugin {

    private AdView bannerView;
    private InterstitialAd interstitialAd;
    private RewardedAd rewardedAd;
    private String lastInterstitialUnitId;
    private String lastRewardedUnitId;
    private boolean isInitialized = false;

    @PluginMethod
    public void initialize(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity not available");
            return;
        }

        lastInterstitialUnitId = activity.getString(R.string.admob_interstitial_id);
        lastRewardedUnitId = activity.getString(R.string.admob_rewarded_id);

        activity.runOnUiThread(() -> {
            MobileAds.initialize(activity, initializationStatus -> {
                isInitialized = true;
                preloadInterstitial(lastInterstitialUnitId);
                preloadRewarded(lastRewardedUnitId);
                JSObject ret = new JSObject();
                ret.put("initialized", true);
                call.resolve(ret);
            });
        });
    }

    private boolean isDebugBuild(Activity activity) {
        return (activity.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    @PluginMethod
    public void showBanner(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity not available");
            return;
        }

        String defaultBannerId = activity.getString(R.string.admob_banner_id);
        String adUnitId = isDebugBuild(activity)
            ? defaultBannerId
            : call.getString("adUnitId", defaultBannerId);
        String position = call.getString("position", "bottom");

        activity.runOnUiThread(() -> {
            if (bannerView != null) {
                bannerView.setVisibility(View.VISIBLE);
                JSObject ret = new JSObject();
                ret.put("shown", true);
                call.resolve(ret);
                return;
            }

            AdView adView = new AdView(activity);
            adView.setAdSize(AdSize.BANNER);
            adView.setAdUnitId(adUnitId);

            FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            );
            params.gravity = "top".equalsIgnoreCase(position)
                ? (Gravity.TOP | Gravity.CENTER_HORIZONTAL)
                : (Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
            params.bottomMargin = "bottom".equalsIgnoreCase(position) ? 8 : 0;

            ViewGroup rootView = activity.findViewById(android.R.id.content);
            if (rootView != null) {
                rootView.addView(adView, params);
                bannerView = adView;
                final boolean isTop = "top".equalsIgnoreCase(position);
                ViewCompat.setOnApplyWindowInsetsListener(adView, (v, windowInsets) -> {
                    Insets bars = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                    );
                    ViewGroup.LayoutParams raw = v.getLayoutParams();
                    if (raw instanceof FrameLayout.LayoutParams) {
                        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) raw;
                        lp.bottomMargin = isTop ? 0 : (bars.bottom + 8);
                        lp.topMargin = isTop ? (bars.top + 8) : 0;
                        v.setLayoutParams(lp);
                    }
                    return windowInsets;
                });
                ViewCompat.requestApplyInsets(adView);
                adView.loadAd(new AdRequest.Builder().build());
            }

            JSObject ret = new JSObject();
            ret.put("shown", bannerView != null);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void hideBanner(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            JSObject ret = new JSObject();
            ret.put("hidden", true);
            call.resolve(ret);
            return;
        }

        activity.runOnUiThread(() -> {
            if (bannerView != null) {
                bannerView.setVisibility(View.GONE);
            }
            JSObject ret = new JSObject();
            ret.put("hidden", true);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void showInterstitial(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            JSObject ret = new JSObject();
            ret.put("shown", false);
            call.resolve(ret);
            return;
        }

        String defaultInterstitialId = activity.getString(R.string.admob_interstitial_id);
        String adUnitId = isDebugBuild(activity)
            ? defaultInterstitialId
            : call.getString("adUnitId", defaultInterstitialId);
        lastInterstitialUnitId = adUnitId;

        activity.runOnUiThread(() -> {
            if (interstitialAd == null) {
                preloadInterstitial(adUnitId);
                JSObject ret = new JSObject();
                ret.put("shown", false);
                call.resolve(ret);
                return;
            }

            InterstitialAd adToShow = interstitialAd;
            interstitialAd = null;
            adToShow.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    preloadInterstitial(lastInterstitialUnitId);
                    JSObject ret = new JSObject();
                    ret.put("shown", true);
                    call.resolve(ret);
                }

                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                    preloadInterstitial(lastInterstitialUnitId);
                    JSObject ret = new JSObject();
                    ret.put("shown", false);
                    call.resolve(ret);
                }
            });
            adToShow.show(activity);
        });
    }

    @PluginMethod
    public void showRewarded(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            JSObject ret = new JSObject();
            ret.put("shown", false);
            ret.put("rewarded", false);
            call.resolve(ret);
            return;
        }

        String defaultRewardedId = activity.getString(R.string.admob_rewarded_id);
        String adUnitId = isDebugBuild(activity)
            ? defaultRewardedId
            : call.getString("adUnitId", defaultRewardedId);
        lastRewardedUnitId = adUnitId;

        activity.runOnUiThread(() -> {
            if (rewardedAd == null) {
                preloadRewarded(adUnitId);
                JSObject ret = new JSObject();
                ret.put("shown", false);
                ret.put("rewarded", false);
                call.resolve(ret);
                return;
            }

            RewardedAd adToShow = rewardedAd;
            rewardedAd = null;
            final boolean[] earned = {false};

            adToShow.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    preloadRewarded(lastRewardedUnitId);
                    JSObject ret = new JSObject();
                    ret.put("shown", true);
                    ret.put("rewarded", earned[0]);
                    call.resolve(ret);
                }

                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                    preloadRewarded(lastRewardedUnitId);
                    JSObject ret = new JSObject();
                    ret.put("shown", false);
                    ret.put("rewarded", false);
                    call.resolve(ret);
                }
            });

            adToShow.show(activity, rewardItem -> earned[0] = true);
        });
    }

    private void preloadInterstitial(String adUnitId) {
        Activity activity = getActivity();
        if (activity == null || !isInitialized || adUnitId == null) return;

        AdRequest request = new AdRequest.Builder().build();
        InterstitialAd.load(activity, adUnitId, request, new InterstitialAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull InterstitialAd ad) {
                interstitialAd = ad;
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError loadAdError) {
                interstitialAd = null;
            }
        });
    }

    private void preloadRewarded(String adUnitId) {
        Activity activity = getActivity();
        if (activity == null || !isInitialized || adUnitId == null) return;

        AdRequest request = new AdRequest.Builder().build();
        RewardedAd.load(activity, adUnitId, request, new RewardedAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull RewardedAd ad) {
                rewardedAd = ad;
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError loadAdError) {
                rewardedAd = null;
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        if (bannerView != null) {
            bannerView.destroy();
            bannerView = null;
        }
        super.handleOnDestroy();
    }
}
