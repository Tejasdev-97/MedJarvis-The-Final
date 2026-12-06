// Honest runtime detection of browser/PWA vs Capacitor Android SIM/Call capabilities.

export const SIM_COMMUNICATION_LIMITATIONS = {
    browserAutomaticSmsSupported: false,
    browserAutomaticCallSupported: false,
    serverSmsSupported: true,
    androidManifestReady: false,
    missingAndroidPermissions: [
        "android.permission.SEND_SMS",
        "android.permission.CALL_PHONE",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.ACCESS_COARSE_LOCATION",
    ],
    reason:
        "Web browsers cannot silently send SMS or place phone calls through a device SIM card. Automatic emergency SMS must use the backend Fast2SMS gateway, while SIM tel:/sms: links require explicit user confirmation on a supported phone.",
};

export function getCommunicationEnvironment() {
    const isCapacitorNative =
        typeof window !== "undefined" &&
        Boolean(
            window.Capacitor?.isNativePlatform?.() ||
                window.Capacitor?.platform === "android" ||
                window.Capacitor?.platform === "ios"
        );

    const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
    const isMobileDevice = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

    return {
        isCapacitorNative,
        isMobileDevice,
        canSilentSendSmsFromClient: false, // Neither web nor current Android build has SEND_SMS native bridge + permission
        canSilentDialFromClient: false, // Current AndroidManifest lacks CALL_PHONE permission; web cannot silent dial
        canOpenDialerLink: true,
        canOpenSmsComposerLink: isMobileDevice || isCapacitorNative,
        serverSmsChannel: "Fast2SMS Gateway (backend)",
    };
}

export function buildTelHref(phone) {
    const cleaned = String(phone || "").replace(/[^\d+]/g, "");
    return cleaned ? `tel:${cleaned}` : "";
}

export function buildSmsHref(phone, message) {
    const cleaned = String(phone || "").replace(/[^\d+]/g, "");
    if (!cleaned) return "";
    const encodedBody = encodeURIComponent(String(message || ""));
    return `sms:${cleaned}?body=${encodedBody}`;
}

