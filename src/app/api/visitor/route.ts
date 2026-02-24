import { NextRequest, NextResponse } from 'next/server';

export interface GeoLocation {
    ip: string;
    city: string;
    region: string;
    country: string;
    countryCode: string;
    lat: number;
    lon: number;
    timezone: string;
    isp: string;
    org: string;
}

export interface VisitorResponse {
    server: {
        ip: string;
        geo: GeoLocation | null;
    };
}

/**
 * Get visitor's IP address from request headers
 */
function getClientIP(request: NextRequest): string {
    // Check various headers for the real IP (behind proxies/load balancers)
    const forwardedFor = request.headers.get('x-forwarded-for');
    if (forwardedFor) {
        return forwardedFor.split(',')[0].trim();
    }

    const realIP = request.headers.get('x-real-ip');
    if (realIP) {
        return realIP;
    }

    // Vercel specific
    const vercelForwardedFor = request.headers.get('x-vercel-forwarded-for');
    if (vercelForwardedFor) {
        return vercelForwardedFor.split(',')[0].trim();
    }

    return '127.0.0.1';
}

/**
 * Fetch geolocation data from ip-api.com (free tier)
 */
async function getGeoLocation(ip: string): Promise<GeoLocation | null> {
    // Don't look up localhost or private IPs
    if (ip === '127.0.0.1' || ip.startsWith('192.168.') || ip.startsWith('10.')) {
        return null;
    }

    try {
        const response = await fetch(
            `http://ip-api.com/json/${ip}?fields=status,message,country,countryCode,region,regionName,city,lat,lon,timezone,isp,org,query`,
            { next: { revalidate: 3600 } } // Cache for 1 hour
        );

        if (!response.ok) {
            return null;
        }

        const data = await response.json();

        if (data.status !== 'success') {
            return null;
        }

        return {
            ip: data.query,
            city: data.city || 'Unknown',
            region: data.regionName || data.region || 'Unknown',
            country: data.country || 'Unknown',
            countryCode: data.countryCode || 'XX',
            lat: data.lat || 0,
            lon: data.lon || 0,
            timezone: data.timezone || 'UTC',
            isp: data.isp || 'Unknown',
            org: data.org || 'Unknown',
        };
    } catch (error) {
        console.error('Geolocation lookup failed:', error);
        return null;
    }
}

export async function GET(request: NextRequest): Promise<NextResponse<VisitorResponse>> {
    const ip = getClientIP(request);
    const geo = await getGeoLocation(ip);

    return NextResponse.json({
        server: {
            ip,
            geo,
        },
    });
}
