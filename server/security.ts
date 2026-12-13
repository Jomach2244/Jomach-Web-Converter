import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

export interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') return null;
    return parsed.projectId;
  } catch {
    return null;
  }
}

function getFirebaseAdminAuth() {
  const projectId = loadFirebaseProjectId();
  if (!projectId) return null;
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer authorization token.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty authorization token.' });
    return;
  }

  const adminAuth = getFirebaseAdminAuth();
  if (!adminAuth) {
    res.status(503).json({
      error: 'Firebase project is not configured on the server yet.',
    });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({
        error: 'Email verification is required before using build and project APIs.',
      });
      return;
    }
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

interface RateBucket {
  timestamps: number[];
}

export function createRateLimiter(options: { windowMs: number; maxRequests: number }) {
  const buckets = new Map<string, RateBucket>();

  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const key = req.user?.uid || req.ip || 'anonymous';
    const existing = buckets.get(key) || { timestamps: [] };
    existing.timestamps = existing.timestamps.filter((ts) => now - ts < options.windowMs);

    if (existing.timestamps.length >= options.maxRequests) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait before submitting additional requests.',
      });
      return;
    }

    existing.timestamps.push(now);
    buckets.set(key, existing);
    next();
  };
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (version === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('::ffff:')) {
      return isPrivateOrReservedIpv4(normalized.slice('::ffff:'.length));
    }
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true; // Link-local
    }
    return false;
  }
  return true;
}

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  hostname?: string;
  protocol?: string;
  resolvedPublicIps?: string[];
  reason?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  '169.254.169.254',
  '0.0.0.0',
  '::1',
]);

export async function validateTargetUrlAgainstSsrf(rawUrl: string): Promise<UrlValidationResult> {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length < 8 || rawUrl.trim().length > 512) {
    return { valid: false, reason: 'URL must be between 8 and 512 characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Malformed URL.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only HTTP and HTTPS schemes are permitted.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Embedded credentials in URLs are not allowed.' };
  }

  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    return { valid: false, reason: 'Only standard HTTP (80) and HTTPS (443) ports are allowed.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return { valid: false, reason: 'Target hostname is blocked by SSRF network protection.' };
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      return { valid: false, reason: 'Direct private, loopback, or metadata IP addresses are blocked.' };
    }
    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      hostname,
      protocol: parsed.protocol,
      resolvedPublicIps: [hostname],
    };
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length) {
      return { valid: false, reason: 'Domain did not resolve to any IP address.' };
    }
    for (const record of records) {
      if (isPrivateOrReservedIp(record.address)) {
        return {
          valid: false,
          reason: 'Resolved IP belongs to a private, loopback, or link-local metadata range.',
        };
      }
    }
    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      hostname,
      protocol: parsed.protocol,
      resolvedPublicIps: records.map((r) => r.address),
    };
  } catch {
    return {
      valid: false,
      reason: 'Unable to resolve hostname via public DNS.',
    };
  }
}

export interface WebsiteInspectionMetadata {
  valid: boolean;
  normalizedUrl?: string;
  hostname?: string;
  protocol?: string;
  httpStatus?: number;
  title?: string;
  description?: string;
  themeColor?: string;
  hasManifest?: boolean;
  reason?: string;
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

export async function inspectPublicWebsiteSafely(
  rawUrl: string
): Promise<WebsiteInspectionMetadata> {
  let currentUrl = rawUrl;
  let lastValidation: UrlValidationResult | null = null;

  for (let hop = 0; hop <= 2; hop++) {
    const validation = await validateTargetUrlAgainstSsrf(currentUrl);
    if (!validation.valid || !validation.normalizedUrl) {
      return {
        valid: false,
        reason: validation.reason || 'Blocked by SSRF protection.',
      };
    }
    lastValidation = validation;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);

      const response = await fetch(validation.normalizedUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'JomachAppStudioInspector/1.0 (+https://jomach.app)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      clearTimeout(timer);

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          return {
            valid: false,
            reason: 'Redirect response missing Location header.',
          };
        }
        currentUrl = new URL(location, validation.normalizedUrl).toString();
        continue;
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
        return {
          valid: true,
          normalizedUrl: validation.normalizedUrl,
          hostname: validation.hostname,
          protocol: validation.protocol,
          httpStatus: response.status,
          hasManifest: false,
        };
      }

      const reader = response.body?.getReader();
      let html = '';
      if (reader) {
        const decoder = new TextDecoder();
        let totalBytes = 0;
        while (totalBytes < 262_144) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          html += decoder.decode(value, { stream: true });
        }
        await reader.cancel().catch(() => {});
      }

      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const descMatch =
        html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{1,500})["']/i) ||
        html.match(/<meta[^>]+content=["']([^"']{1,500})["'][^>]+name=["']description["']/i);
      const themeMatch =
        html.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-fA-F]{6})["']/i) ||
        html.match(/<meta[^>]+content=["'](#[0-9a-fA-F]{6})["'][^>]+name=["']theme-color["']/i);
      const manifestMatch = html.match(/<link[^>]+rel=["'][^"']*manifest[^"']*["']/i);

      return {
        valid: true,
        normalizedUrl: validation.normalizedUrl,
        hostname: validation.hostname,
        protocol: validation.protocol,
        httpStatus: response.status,
        title: titleMatch?.[1] ? decodeBasicEntities(titleMatch[1]).slice(0, 60) : undefined,
        description: descMatch?.[1] ? decodeBasicEntities(descMatch[1]).slice(0, 500) : undefined,
        themeColor: themeMatch?.[1] || undefined,
        hasManifest: Boolean(manifestMatch),
      };
    } catch {
      return {
        valid: true,
        normalizedUrl: lastValidation.normalizedUrl,
        hostname: lastValidation.hostname,
        protocol: lastValidation.protocol,
        reason: 'SSRF network validation passed, though the remote host did not return HTML within 6 seconds.',
      };
    }
  }

  return {
    valid: false,
    reason: 'Too many HTTP redirects while validating target URL.',
  };
}

