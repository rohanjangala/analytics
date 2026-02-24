/**
 * Client-side browser fingerprinting utilities
 * Collects identification, hardware, and display information
 */

export interface FingerprintData {
    // Basic Identification
    fingerprintId: string;
    userAgent: string;
    platform: string;
    language: string;
    languages: string[];
    cookiesEnabled: boolean;
    doNotTrack: boolean;

    // Display
    screenWidth: number;
    screenHeight: number;
    screenColorDepth: number;
    devicePixelRatio: number;
    windowWidth: number;
    windowHeight: number;

    // Hardware
    hardwareConcurrency: number;
    deviceMemory: number | null;
    maxTouchPoints: number;

    // GPU (WebGL)
    webglVendor: string | null;
    webglRenderer: string | null;

    // Timezone
    timezone: string;
    timezoneOffset: number;

    // Canvas fingerprint (for unique ID generation)
    canvasFingerprint: string;
}

/**
 * Generate a simple hash from a string
 */
function simpleHash(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(16).padStart(8, '0');
}

/**
 * Generate a canvas fingerprint
 */
function getCanvasFingerprint(): string {
    try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return 'no-canvas';

        canvas.width = 200;
        canvas.height = 50;

        // Draw text with various styles
        ctx.textBaseline = 'top';
        ctx.font = '14px Arial';
        ctx.fillStyle = '#f60';
        ctx.fillRect(125, 1, 62, 20);
        ctx.fillStyle = '#069';
        ctx.fillText('Hello, world!', 2, 15);
        ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
        ctx.fillText('Hello, world!', 4, 17);

        // Get data URL and hash it
        const dataUrl = canvas.toDataURL();
        return simpleHash(dataUrl);
    } catch {
        return 'error';
    }
}

/**
 * Get WebGL information
 */
function getWebGLInfo(): { vendor: string | null; renderer: string | null } {
    try {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
        if (!gl || !(gl instanceof WebGLRenderingContext)) {
            return { vendor: null, renderer: null };
        }

        const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
        if (!debugInfo) {
            return { vendor: null, renderer: null };
        }

        return {
            vendor: gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL),
            renderer: gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL),
        };
    } catch {
        return { vendor: null, renderer: null };
    }
}

/**
 * Collect all fingerprint data from the browser
 */
export async function collectFingerprint(): Promise<FingerprintData> {
    const webgl = getWebGLInfo();
    const canvasFingerprint = getCanvasFingerprint();

    // Build unique fingerprint ID from stable factors
    const fingerprintFactors = [
        navigator.userAgent,
        navigator.platform,
        navigator.language,
        screen.width.toString(),
        screen.height.toString(),
        screen.colorDepth.toString(),
        navigator.hardwareConcurrency?.toString() || '0',
        webgl.renderer || '',
        canvasFingerprint,
        Intl.DateTimeFormat().resolvedOptions().timeZone,
    ].join('|');

    const fingerprintId = simpleHash(fingerprintFactors);

    return {
        // Basic Identification
        fingerprintId,
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        language: navigator.language,
        languages: [...navigator.languages],
        cookiesEnabled: navigator.cookieEnabled,
        doNotTrack: navigator.doNotTrack === '1',

        // Display
        screenWidth: screen.width,
        screenHeight: screen.height,
        screenColorDepth: screen.colorDepth,
        devicePixelRatio: window.devicePixelRatio || 1,
        windowWidth: window.innerWidth,
        windowHeight: window.innerHeight,

        // Hardware
        hardwareConcurrency: navigator.hardwareConcurrency || 0,
        deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory || null,
        maxTouchPoints: navigator.maxTouchPoints || 0,

        // GPU
        webglVendor: webgl.vendor,
        webglRenderer: webgl.renderer,

        // Timezone
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        timezoneOffset: new Date().getTimezoneOffset(),

        // Canvas
        canvasFingerprint,
    };
}
