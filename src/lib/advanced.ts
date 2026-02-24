/**
 * Advanced detection utilities
 * Browser extensions, installed apps, VPN detection, social logins
 */

// ============================================
// BROWSER EXTENSION DETECTION
// ============================================

export interface ExtensionDetectionResult {
    extensions: string[];
}

/**
 * Detect common browser extensions by checking for injected DOM elements or globals
 */
export async function detectExtensions(): Promise<string[]> {
    const detected: string[] = [];

    const checks: Array<{ name: string; check: () => boolean }> = [
        {
            name: 'LastPass',
            check: () =>
                !!document.querySelector('[data-lastpass-root]') ||
                !!(window as Window & { __LASTPASS_EXTENSION_LOADED__?: unknown }).__LASTPASS_EXTENSION_LOADED__,
        },
        {
            name: 'Grammarly',
            check: () =>
                !!document.querySelector('grammarly-desktop-integration') ||
                !!document.querySelector('[data-grammarly-shadow-root]'),
        },
        {
            name: 'React DevTools',
            check: () =>
                !!(window as Window & { __REACT_DEVTOOLS_GLOBAL_HOOK__?: unknown }).__REACT_DEVTOOLS_GLOBAL_HOOK__,
        },
        {
            name: 'Vue DevTools',
            check: () =>
                !!(window as Window & { __VUE_DEVTOOLS_GLOBAL_HOOK__?: unknown }).__VUE_DEVTOOLS_GLOBAL_HOOK__,
        },
        {
            name: 'Redux DevTools',
            check: () =>
                !!(window as Window & { __REDUX_DEVTOOLS_EXTENSION__?: unknown }).__REDUX_DEVTOOLS_EXTENSION__,
        },
        {
            name: 'Honey',
            check: () => !!document.querySelector('[data-honey-container]'),
        },
        {
            name: 'Dashlane',
            check: () => !!document.querySelector('[data-dashlanecreated]'),
        },
        {
            name: '1Password',
            check: () =>
                !!document.querySelector('[data-onepassword-extension]') ||
                !!document.querySelector('[data-com-onepassword-version]'),
        },
        {
            name: 'Bitwarden',
            check: () => !!document.querySelector('[data-bwautofill]'),
        },
    ];

    for (const { name, check } of checks) {
        try {
            if (check()) detected.push(name);
        } catch {
            // Ignore errors
        }
    }

    return detected;
}

// ============================================
// CRYPTO WALLET DETECTION
// ============================================

export function detectCryptoWallets(): string[] {
    const wallets: string[] = [];

    const win = window as Window & {
        ethereum?: { isMetaMask?: boolean; isCoinbaseWallet?: boolean; isBraveWallet?: boolean };
        solana?: { isPhantom?: boolean };
        phantom?: { solana?: unknown };
        coinbaseWalletExtension?: unknown;
        trustwallet?: unknown;
        BinanceChain?: unknown;
        solflare?: unknown;
        tronWeb?: unknown;
        tronLink?: unknown;
    };

    if (win.ethereum?.isMetaMask) wallets.push('MetaMask');
    if (win.ethereum?.isCoinbaseWallet || win.coinbaseWalletExtension) wallets.push('Coinbase Wallet');
    if (win.ethereum?.isBraveWallet) wallets.push('Brave Wallet');
    if (win.solana?.isPhantom || win.phantom?.solana) wallets.push('Phantom');
    if (win.trustwallet) wallets.push('Trust Wallet');
    if (win.BinanceChain) wallets.push('Binance Wallet');
    if (win.solflare) wallets.push('Solflare');
    if (win.tronWeb || win.tronLink) wallets.push('TronLink');

    // Generic Ethereum provider
    if (win.ethereum && wallets.length === 0) wallets.push('Unknown Web3 Wallet');

    return wallets;
}

// ============================================
// INSTALLED APPS DETECTION (Protocol Handlers)
// ============================================

export interface InstalledAppsResult {
    apps: string[];
}

/**
 * Detect installed apps by checking custom URL protocol handlers
 * This uses an iframe-based timing attack
 */
export async function detectInstalledApps(): Promise<string[]> {
    const apps: string[] = [];

    // List of apps with their custom protocols
    const appProtocols = [
        { name: 'Discord', protocol: 'discord://' },
        { name: 'Slack', protocol: 'slack://' },
        { name: 'Zoom', protocol: 'zoommtg://' },
        { name: 'Spotify', protocol: 'spotify://' },
        { name: 'Steam', protocol: 'steam://' },
        { name: 'VS Code', protocol: 'vscode://' },
        { name: 'Telegram', protocol: 'tg://' },
        { name: 'Skype', protocol: 'skype://' },
        { name: 'Microsoft Teams', protocol: 'msteams://' },
        { name: 'Figma', protocol: 'figma://' },
    ];

    // Use a simple detection via checking if the protocol is registered
    // This is a simplified version - full detection requires more complex timing
    for (const { name, protocol } of appProtocols) {
        try {
            const detected = await checkProtocol(protocol);
            if (detected) apps.push(name);
        } catch {
            // Protocol check failed
        }
    }

    return apps;
}

/**
 * Check if a protocol handler is registered
 * Uses an iframe + blur detection approach
 */
function checkProtocol(protocol: string): Promise<boolean> {
    return new Promise((resolve) => {
        // Create a hidden iframe
        const iframe = document.createElement('iframe');
        iframe.style.display = 'none';
        document.body.appendChild(iframe);

        let resolved = false;

        const cleanup = () => {
            if (!resolved) {
                resolved = true;
                document.body.removeChild(iframe);
            }
        };

        // If the protocol is handled, the browser may trigger a blur event
        const handleBlur = () => {
            cleanup();
            resolve(true);
        };

        window.addEventListener('blur', handleBlur, { once: true });

        // Timeout - if nothing happens, the protocol isn't registered
        setTimeout(() => {
            window.removeEventListener('blur', handleBlur);
            cleanup();
            resolve(false);
        }, 500);

        // Try to navigate the iframe to the protocol
        try {
            if (iframe.contentWindow) {
                iframe.contentWindow.location.href = protocol;
            }
        } catch {
            cleanup();
            resolve(false);
        }
    });
}

// ============================================
// VPN DETECTION
// ============================================

export interface VPNDetectionResult {
    likelyUsingVPN: boolean;
    timezoneIPMismatch: boolean;
    webrtcLeak: boolean;
    reasons: string[];
}

/**
 * Get the current UTC offset for a timezone in minutes
 * Returns null if the timezone is invalid
 */
function getTimezoneOffset(tz: string): number | null {
    try {
        const now = new Date();
        // Format a date in the target timezone and extract the offset
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: tz,
            timeZoneName: 'longOffset',
        });
        const parts = formatter.formatToParts(now);
        const offsetPart = parts.find(p => p.type === 'timeZoneName')?.value;

        if (!offsetPart) return null;

        // Parse offset like "GMT+05:30" or "GMT-08:00"
        const match = offsetPart.match(/GMT([+-])(\d{1,2}):?(\d{2})?/);
        if (!match) return 0; // GMT/UTC

        const sign = match[1] === '+' ? 1 : -1;
        const hours = parseInt(match[2], 10);
        const minutes = parseInt(match[3] || '0', 10);

        return sign * (hours * 60 + minutes);
    } catch {
        return null;
    }
}

/**
 * Check if two timezones are equivalent (same UTC offset)
 */
function timezonesMatch(tz1: string, tz2: string): boolean {
    const offset1 = getTimezoneOffset(tz1);
    const offset2 = getTimezoneOffset(tz2);

    // If we can't determine offsets, fall back to string comparison
    if (offset1 === null || offset2 === null) {
        return tz1 === tz2;
    }

    return offset1 === offset2;
}

/**
 * Detect VPN/Proxy usage by comparing server timezone with client timezone
 */
export function detectVPN(serverTimezone: string | undefined): VPNDetectionResult {
    const result: VPNDetectionResult = {
        likelyUsingVPN: false,
        timezoneIPMismatch: false,
        webrtcLeak: false,
        reasons: [],
    };

    const clientTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    // Check timezone mismatch using UTC offset comparison
    if (serverTimezone && !timezonesMatch(serverTimezone, clientTimezone)) {
        result.timezoneIPMismatch = true;
        result.likelyUsingVPN = true;
        result.reasons.push(`Timezone mismatch: IP says ${serverTimezone}, browser says ${clientTimezone}`);
    }

    return result;
}

// ============================================
// SOCIAL LOGIN DETECTION
// ============================================

export interface SocialLoginResult {
    google: boolean;
    facebook: boolean;
    twitter: boolean;
    linkedin: boolean;
    github: boolean;
    reddit: boolean;
    amazon: boolean;
    microsoft: boolean;
}

/**
 * Detect social media logins by checking localStorage/sessionStorage for service-specific keys
 */
export function detectSocialLogins(): SocialLoginResult {
    const results: SocialLoginResult = {
        google: false,
        facebook: false,
        twitter: false,
        linkedin: false,
        github: false,
        reddit: false,
        amazon: false,
        microsoft: false,
    };

    try {
        const storageKeys = Object.keys(localStorage);
        const sessionKeys = Object.keys(sessionStorage);
        const allKeys = [...storageKeys, ...sessionKeys].map((k) => k.toLowerCase());

        const servicePatterns: Record<keyof SocialLoginResult, string[]> = {
            google: ['google', 'gapi', 'youtube', 'gmail', 'gsi'],
            facebook: ['facebook', 'fb_', 'fblo', 'meta'],
            twitter: ['twitter', 'twtr', 'x.com'],
            linkedin: ['linkedin', 'li_'],
            github: ['github', 'gh_'],
            reddit: ['reddit'],
            amazon: ['amazon', 'amzn'],
            microsoft: ['microsoft', 'msal', 'office', 'azure'],
        };

        for (const [service, patterns] of Object.entries(servicePatterns)) {
            for (const key of allKeys) {
                for (const pattern of patterns) {
                    if (key.includes(pattern)) {
                        results[service as keyof SocialLoginResult] = true;
                        break;
                    }
                }
                if (results[service as keyof SocialLoginResult]) break;
            }
        }
    } catch {
        // Storage access denied
    }

    return results;
}

// ============================================
// COMBINED ADVANCED DATA COLLECTION
// ============================================

export interface AdvancedData {
    extensions: string[];
    cryptoWallets: string[];
    installedApps: string[];
    vpn: VPNDetectionResult;
    socialLogins: SocialLoginResult;
}

export async function collectAdvancedData(serverTimezone?: string): Promise<AdvancedData> {
    const extensions = await detectExtensions();

    // NOTE: Installed apps detection is disabled because it triggers
    // browser popups asking to open external applications (xdg-open).
    // const installedApps = await detectInstalledApps();

    return {
        extensions,
        cryptoWallets: detectCryptoWallets(),
        installedApps: [], // Disabled - causes popup spam
        vpn: detectVPN(serverTimezone),
        socialLogins: detectSocialLogins(),
    };
}
