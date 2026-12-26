package com.royals.cosmoforge;

import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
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
import com.google.android.gms.ads.AdListener;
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
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

/**
 * Native Capacitor plugin for Google AdMob (Banner, Interstitial, Rewarded).
 * Places the banner in a dedicated non-overlapping container stacked outside
 * the WebView inside a vertical LinearLayout so ads can never obscure content.
 */
@CapacitorPlugin(name = "AdMobPlugin")
public class AdMobPlugin extends Plugin {

    private static final int BANNER_BG_COLOR = Color.parseColor("#02040a");
    private static final int BANNER_DIVIDER_COLOR = Color.parseColor("#1e293b");

    private LinearLayout hostLayout;
    private View webContainer;
    private LinearLayout bannerContainer;
    private AdView bannerView;
    private boolean bannerIsTop = false;
    private boolean bannerRequestedVisible = false;
    private boolean bannerLoaded = false;

    private InterstitialAd interstitialAd;
    private RewardedAd rewardedAd;
    private String lastInterstitialUnitId;
    private String lastRewardedUnitId;
    private boolean isInitialized = false;
    private ConsentInformation consentInformation;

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
            consentInformation = UserMessagingPlatform.getConsentInformation(activity);
            consentInformation.requestConsentInfoUpdate(
                activity,
                new ConsentRequestParameters.Builder().build(),
                // Shows Google's consent form only where the law asks for it (EEA, UK, Switzerland)
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(
                    activity,
                    formError -> startAds(activity, call)
                ),
                // Offline or no form configured: canRequestAds() still reflects any earlier choice
                requestError -> startAds(activity, call)
            );
        });
    }

    private boolean canRequestAds() {
        return consentInformation != null && consentInformation.canRequestAds();
    }

    private JSObject adsStatus() {
        JSObject ret = new JSObject();
        ret.put("initialized", isInitialized);
        ret.put(
            "privacyOptionsRequired",
            consentInformation != null
                && consentInformation.getPrivacyOptionsRequirementStatus()
                    == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED
        );
        return ret;
    }

    /** Starts the ads SDK once consent allows it, then answers the call. No ad is requested before this. */
    private void startAds(Activity activity, PluginCall call) {
        if (isInitialized || !canRequestAds()) {
            call.resolve(adsStatus());
            return;
        }
        MobileAds.initialize(activity, initializationStatus -> activity.runOnUiThread(() -> {
            isInitialized = true;
            preloadInterstitial(lastInterstitialUnitId);
            preloadRewarded(lastRewardedUnitId);
            if (bannerRequestedVisible) {
                updateBannerVisibility();
                loadBanner();
            }
            call.resolve(adsStatus());
        }));
    }

    /** Lets people change their consent choice later, which Google requires where consent applies. */
    @PluginMethod
    public void showPrivacyOptions(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity not available");
            return;
        }
        activity.runOnUiThread(() ->
            UserMessagingPlatform.showPrivacyOptionsForm(activity, formError -> {
                if (formError != null) {
                    call.reject(formError.getMessage());
                } else {
                    startAds(activity, call);
                }
            })
        );
    }

    private void loadBanner() {
        if (bannerView != null && isInitialized && canRequestAds() && !bannerLoaded) {
            bannerView.loadAd(new AdRequest.Builder().build());
        }
    }

    private boolean isDebugBuild(Activity activity) {
        return (activity.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    private int dpToPx(Activity activity, int dp) {
        return Math.round(dp * activity.getResources().getDisplayMetrics().density);
    }

    private void ensureBannerHost(Activity activity, boolean isTop) {
        if (hostLayout != null && bannerContainer != null) {
            return;
        }

        ViewGroup rootView = activity.findViewById(android.R.id.content);
        if (rootView == null || rootView.getChildCount() == 0) {
            return;
        }

        bannerIsTop = isTop;
        webContainer = rootView.getChildAt(0);
        rootView.removeView(webContainer);

        hostLayout = new LinearLayout(activity);
        hostLayout.setOrientation(LinearLayout.VERTICAL);
        hostLayout.setBackgroundColor(BANNER_BG_COLOR);

        LinearLayout.LayoutParams webParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            0,
            1f
        );

        bannerContainer = new LinearLayout(activity);
        bannerContainer.setOrientation(LinearLayout.VERTICAL);
        bannerContainer.setGravity(Gravity.CENTER_HORIZONTAL);
        bannerContainer.setBackgroundColor(BANNER_BG_COLOR);
        bannerContainer.setVisibility(View.GONE);

        // Crisp 1dp divider between app content and AdMob banner
        View divider = new View(activity);
        divider.setBackgroundColor(BANNER_DIVIDER_COLOR);
        LinearLayout.LayoutParams dividerParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            Math.max(1, dpToPx(activity, 1))
        );

        LinearLayout.LayoutParams bannerParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );

        if (isTop) {
            hostLayout.addView(bannerContainer, bannerParams);
            hostLayout.addView(webContainer, webParams);
        } else {
            bannerContainer.addView(divider, dividerParams);
            hostLayout.addView(webContainer, webParams);
            hostLayout.addView(bannerContainer, bannerParams);
        }

        rootView.addView(
            hostLayout,
            new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        );

        // Keep banner strictly above system nav bars / gesture bar, and strip the consumed
        // edge inset before forwarding to the WebView so CSS safe-area never double-pads.
        ViewCompat.setOnApplyWindowInsetsListener(hostLayout, (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());

            boolean bannerShowing =
                bannerContainer != null && bannerContainer.getVisibility() == View.VISIBLE;

            if (bannerShowing) {
                int padV = dpToPx(activity, 4);
                int padTop = bannerIsTop ? (bars.top + padV) : 0;
                int padBottom = bannerIsTop ? 0 : (Math.max(bars.bottom, ime.bottom) + padV);
                bannerContainer.setPadding(bars.left, padTop, bars.right, padBottom);

                // Strip the inset consumed by the banner before passing insets to the WebView.
                Insets sysBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
                Insets trimmedSysBars = Insets.of(
                    sysBars.left,
                    bannerIsTop ? 0 : sysBars.top,
                    sysBars.right,
                    bannerIsTop ? sysBars.bottom : 0
                );
                WindowInsetsCompat forwarded = new WindowInsetsCompat.Builder(windowInsets)
                    .setInsets(WindowInsetsCompat.Type.systemBars(), trimmedSysBars)
                    .build();
                if (webContainer != null) {
                    ViewCompat.dispatchApplyWindowInsets(webContainer, forwarded);
                }
                return WindowInsetsCompat.CONSUMED;
            }

            if (webContainer != null) {
                ViewCompat.dispatchApplyWindowInsets(webContainer, windowInsets);
            }
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(hostLayout);
    }

    private void updateBannerVisibility() {
        if (bannerContainer == null || hostLayout == null) {
            return;
        }
        // Reserve no space while ads may not be requested yet
        int targetVisibility = bannerRequestedVisible && isInitialized ? View.VISIBLE : View.GONE;
        if (bannerContainer.getVisibility() != targetVisibility) {
            bannerContainer.setVisibility(targetVisibility);
            ViewCompat.requestApplyInsets(hostLayout);
        }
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
        final boolean isTop = "top".equalsIgnoreCase(position);

        activity.runOnUiThread(() -> {
            bannerRequestedVisible = true;
            ensureBannerHost(activity, isTop);

            if (bannerContainer == null) {
                JSObject ret = new JSObject();
                ret.put("shown", false);
                call.resolve(ret);
                return;
            }

            if (bannerView != null) {
                bannerView.setVisibility(View.VISIBLE);
                updateBannerVisibility();
                loadBanner();
                JSObject ret = new JSObject();
                ret.put("shown", true);
                call.resolve(ret);
                return;
            }

            AdView adView = new AdView(activity);
            adView.setAdSize(AdSize.BANNER);
            adView.setAdUnitId(adUnitId);
            adView.setAdListener(new AdListener() {
                @Override
                public void onAdLoaded() {
                    bannerLoaded = true;
                    updateBannerVisibility();
                }

                @Override
                public void onAdFailedToLoad(@NonNull LoadAdError loadAdError) {
                    bannerLoaded = false;
                    // Collapse the reserved bar so no empty black strip remains if ad fails
                    if (bannerContainer != null && hostLayout != null) {
                        bannerContainer.setVisibility(View.GONE);
                        ViewCompat.requestApplyInsets(hostLayout);
                    }
                }
            });

            LinearLayout.LayoutParams adParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            );
            adParams.gravity = Gravity.CENTER_HORIZONTAL;
            int vertPad = dpToPx(activity, 4);
            adParams.topMargin = vertPad;
            adParams.bottomMargin = vertPad;

            bannerContainer.addView(adView, adParams);
            bannerView = adView;

            // Show the dedicated non-overlapping container immediately so the WebView cleanly
            // reserves space and never gets obscured when the ad renders.
            updateBannerVisibility();
            loadBanner();

            JSObject ret = new JSObject();
            ret.put("shown", true);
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
            bannerRequestedVisible = false;
            if (bannerView != null) {
                bannerView.setVisibility(View.GONE);
            }
            updateBannerVisibility();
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
        if (activity == null || !isInitialized || !canRequestAds() || adUnitId == null) return;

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
        if (activity == null || !isInitialized || !canRequestAds() || adUnitId == null) return;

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
    protected void handleOnPause() {
        if (bannerView != null) {
            bannerView.pause();
        }
        super.handleOnPause();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (bannerView != null) {
            bannerView.resume();
        }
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
