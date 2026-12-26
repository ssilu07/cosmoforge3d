package com.royals.cosmoforge;

import android.app.Activity;
import androidx.annotation.NonNull;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Native Capacitor plugin for Google Play Billing Library v8.
 * Supports both One-Time products (INAPP) and Monthly Subscriptions (SUBS),
 * automatic acknowledgment, live price queries, and purchase restoration.
 */
@CapacitorPlugin(name = "BillingPlugin")
public class BillingPlugin extends Plugin implements PurchasesUpdatedListener {

    private BillingClient billingClient;
    private boolean isConnected = false;
    private final Map<String, ProductDetails> cachedProducts = new HashMap<>();
    private PluginCall pendingPurchaseCall;
    private String pendingProductId;

    @PluginMethod
    public void initialize(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity not available");
            return;
        }

        if (billingClient == null) {
            PendingPurchasesParams pendingParams = PendingPurchasesParams.newBuilder()
                .enableOneTimeProducts()
                .build();

            billingClient = BillingClient.newBuilder(activity)
                .setListener(this)
                .enablePendingPurchases(pendingParams)
                .build();
        }

        if (isConnected) {
            resolveWithOwnedPurchases(call, true);
            return;
        }

        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult billingResult) {
                if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    isConnected = true;
                    resolveWithOwnedPurchases(call, true);
                } else {
                    isConnected = false;
                    JSObject ret = new JSObject();
                    ret.put("ready", false);
                    ret.put("ownedProductIds", new JSArray());
                    ret.put("message", billingResult.getDebugMessage());
                    call.resolve(ret);
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                isConnected = false;
            }
        });
    }

    @PluginMethod
    public void queryProducts(PluginCall call) {
        if (!isConnected || billingClient == null) {
            JSObject ret = new JSObject();
            ret.put("products", new JSArray());
            call.resolve(ret);
            return;
        }

        List<String> inappIds = toStringList(call.getArray("productIds"));
        List<String> subsIds = toStringList(call.getArray("subsProductIds"));
        JSArray combined = new JSArray();

        queryByType(inappIds, BillingClient.ProductType.INAPP, combined, () -> {
            queryByType(subsIds, BillingClient.ProductType.SUBS, combined, () -> {
                JSObject ret = new JSObject();
                ret.put("products", combined);
                call.resolve(ret);
            });
        });
    }

    private void queryByType(List<String> ids, String productType, JSArray out, Runnable onDone) {
        if (ids.isEmpty() || billingClient == null) {
            onDone.run();
            return;
        }

        List<QueryProductDetailsParams.Product> productList = new ArrayList<>();
        for (String id : ids) {
            productList.add(
                QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(id)
                    .setProductType(productType)
                    .build()
            );
        }

        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
            .setProductList(productList)
            .build();

        billingClient.queryProductDetailsAsync(params, (billingResult, queryProductDetailsResult) -> {
            List<ProductDetails> detailsList = queryProductDetailsResult != null
                ? queryProductDetailsResult.getProductDetailsList()
                : null;
            if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && detailsList != null) {
                for (ProductDetails details : detailsList) {
                    cachedProducts.put(details.getProductId(), details);
                    JSObject item = new JSObject();
                    item.put("productId", details.getProductId());
                    item.put("productType", productType);
                    item.put("title", details.getTitle());
                    item.put("description", details.getDescription());
                    item.put("formattedPrice", extractFormattedPrice(details, productType));
                    out.put(item);
                }
            }
            onDone.run();
        });
    }

    private String extractFormattedPrice(ProductDetails details, String productType) {
        if (BillingClient.ProductType.SUBS.equals(productType)) {
            List<ProductDetails.SubscriptionOfferDetails> offers = details.getSubscriptionOfferDetails();
            if (offers != null && !offers.isEmpty()) {
                List<ProductDetails.PricingPhase> phases = offers.get(0).getPricingPhases().getPricingPhaseList();
                if (!phases.isEmpty()) {
                    // Use the last (recurring base plan) phase price
                    return phases.get(phases.size() - 1).getFormattedPrice();
                }
            }
            return "";
        }
        ProductDetails.OneTimePurchaseOfferDetails offer = details.getOneTimePurchaseOfferDetails();
        return offer != null ? offer.getFormattedPrice() : "";
    }

    @PluginMethod
    public void purchase(PluginCall call) {
        Activity activity = getActivity();
        String productId = call.getString("productId");
        String requestedType = call.getString("productType", BillingClient.ProductType.INAPP);
        String billingType = BillingClient.ProductType.SUBS.equalsIgnoreCase(requestedType)
            ? BillingClient.ProductType.SUBS
            : BillingClient.ProductType.INAPP;

        if (activity == null || !isConnected || billingClient == null || productId == null) {
            JSObject ret = new JSObject();
            ret.put("success", false);
            ret.put("message", "Google Play Billing is not ready yet.");
            call.resolve(ret);
            return;
        }

        ProductDetails cached = cachedProducts.get(productId);
        if (cached != null && billingType.equals(cached.getProductType())) {
            launchBillingFlow(activity, call, cached, billingType);
            return;
        }

        QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(productId)
            .setProductType(billingType)
            .build();

        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
            .setProductList(Collections.singletonList(product))
            .build();

        billingClient.queryProductDetailsAsync(params, (billingResult, queryProductDetailsResult) -> {
            List<ProductDetails> productDetailsList = queryProductDetailsResult != null
                ? queryProductDetailsResult.getProductDetailsList()
                : null;
            if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK
                && productDetailsList != null && !productDetailsList.isEmpty()) {
                ProductDetails details = productDetailsList.get(0);
                cachedProducts.put(details.getProductId(), details);
                launchBillingFlow(activity, call, details, billingType);
            } else {
                JSObject ret = new JSObject();
                ret.put("success", false);
                ret.put("message", "Product not found in Google Play Console yet (" + productId + ").");
                call.resolve(ret);
            }
        });
    }

    private void launchBillingFlow(
        Activity activity,
        PluginCall call,
        ProductDetails details,
        String billingType
    ) {
        BillingFlowParams.ProductDetailsParams.Builder pdBuilder =
            BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details);

        if (BillingClient.ProductType.SUBS.equals(billingType)) {
            List<ProductDetails.SubscriptionOfferDetails> offers = details.getSubscriptionOfferDetails();
            if (offers == null || offers.isEmpty()) {
                JSObject ret = new JSObject();
                ret.put("success", false);
                ret.put("message", "No active subscription base plan found for " + details.getProductId());
                call.resolve(ret);
                return;
            }
            pdBuilder.setOfferToken(offers.get(0).getOfferToken());
        }

        pendingPurchaseCall = call;
        pendingProductId = details.getProductId();

        BillingFlowParams flowParams = BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(Collections.singletonList(pdBuilder.build()))
            .build();

        activity.runOnUiThread(() -> {
            BillingResult result = billingClient.launchBillingFlow(activity, flowParams);
            if (result.getResponseCode() != BillingClient.BillingResponseCode.OK && pendingPurchaseCall != null) {
                PluginCall active = pendingPurchaseCall;
                pendingPurchaseCall = null;
                JSObject ret = new JSObject();
                ret.put("success", false);
                ret.put("message", result.getDebugMessage());
                active.resolve(ret);
            }
        });
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult billingResult, List<Purchase> purchases) {
        PluginCall activeCall = pendingPurchaseCall;
        pendingPurchaseCall = null;

        int code = billingResult.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
            boolean granted = false;
            boolean pending = false;
            for (Purchase purchase : purchases) {
                if (purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    acknowledgeIfNeeded(purchase);
                    granted = true;
                } else if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                    pending = true;
                }
            }
            if (activeCall != null) {
                JSObject ret = new JSObject();
                ret.put("success", granted);
                ret.put("pending", pending && !granted);
                ret.put("productId", pendingProductId);
                activeCall.resolve(ret);
            }
            return;
        }

        if (activeCall != null) {
            JSObject ret = new JSObject();
            ret.put("success", false);
            ret.put("cancelled", code == BillingClient.BillingResponseCode.USER_CANCELED);
            ret.put("message", billingResult.getDebugMessage());
            activeCall.resolve(ret);
        }
    }

    @PluginMethod
    public void restorePurchases(PluginCall call) {
        if (!isConnected || billingClient == null) {
            JSObject ret = new JSObject();
            ret.put("ownedProductIds", new JSArray());
            ret.put("message", "Google Play Billing not connected.");
            call.resolve(ret);
            return;
        }
        resolveWithOwnedPurchases(call, false);
    }

    private void resolveWithOwnedPurchases(PluginCall call, boolean includeReadyFlag) {
        Set<String> owned = new HashSet<>();
        // Stays true only if Play answers both queries; the web layer revokes access only when verified.
        AtomicBoolean verified = new AtomicBoolean(true);
        queryOwnedByType(BillingClient.ProductType.INAPP, owned, verified, () -> {
            queryOwnedByType(BillingClient.ProductType.SUBS, owned, verified, () -> {
                JSArray ownedArr = new JSArray();
                for (String id : owned) {
                    ownedArr.put(id);
                }
                JSObject ret = new JSObject();
                if (includeReadyFlag) {
                    ret.put("ready", true);
                }
                ret.put("verified", verified.get());
                ret.put("ownedProductIds", ownedArr);
                call.resolve(ret);
            });
        });
    }

    private void queryOwnedByType(
        String productType,
        Set<String> owned,
        AtomicBoolean verified,
        Runnable onDone
    ) {
        if (billingClient == null) {
            verified.set(false);
            onDone.run();
            return;
        }
        QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
            .setProductType(productType)
            .build();

        billingClient.queryPurchasesAsync(params, (billingResult, purchasesList) -> {
            if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && purchasesList != null) {
                for (Purchase purchase : purchasesList) {
                    if (purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                        acknowledgeIfNeeded(purchase);
                        owned.addAll(purchase.getProducts());
                    }
                }
            } else {
                verified.set(false);
            }
            onDone.run();
        });
    }

    private List<String> toStringList(JSArray arr) {
        List<String> list = new ArrayList<>();
        if (arr == null) return list;
        for (int i = 0; i < arr.length(); i++) {
            try {
                String value = arr.getString(i);
                if (value != null && !value.isEmpty()) {
                    list.add(value);
                }
            } catch (Exception ignored) {
                // skip malformed entry
            }
        }
        return list;
    }

    private void acknowledgeIfNeeded(Purchase purchase) {
        if (!purchase.isAcknowledged() && billingClient != null) {
            AcknowledgePurchaseParams params = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(purchase.getPurchaseToken())
                .build();
            billingClient.acknowledgePurchase(params, billingResult -> {
                // Google Play acknowledges purchases silently
            });
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (billingClient != null) {
            billingClient.endConnection();
            billingClient = null;
        }
        super.handleOnDestroy();
    }
}
