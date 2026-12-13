import { z } from 'zod';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules constraints
export const BLUEPRINT_LIMITS = {
  idRegex: /^[a-zA-Z0-9_-]+$/,
  versionRegex: /^[0-9]+\.[0-9]+\.[0-9]+$/,
  packageIdRegex: /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/,
  hexColorRegex: /^#[0-9a-fA-F]{6}$/,
  httpUrlRegex: /^https?:\/\/.+/,
  projectNameMin: 2,
  projectNameMax: 100,
  appNameMin: 2,
  appNameMax: 60,
  appDescriptionMax: 500,
  websiteUrlMin: 8,
  websiteUrlMax: 512,
  packageIdMin: 3,
  packageIdMax: 120,
  displayNameMax: 120,
  ticketSubjectMin: 3,
  ticketSubjectMax: 150,
  ticketMessageMin: 10,
  ticketMessageMax: 2000,
} as const;

export const websiteUrlSchema = z
  .string()
  .trim()
  .min(BLUEPRINT_LIMITS.websiteUrlMin, 'Enter a full website URL starting with https:// or http://')
  .max(BLUEPRINT_LIMITS.websiteUrlMax, 'Website URL must be 512 characters or fewer')
  .regex(BLUEPRINT_LIMITS.httpUrlRegex, 'URL must start with http:// or https://')
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
    } catch {
      return false;
    }
  }, 'Invalid URL format');

export const projectInputSchema = z.object({
  projectName: z
    .string()
    .trim()
    .min(BLUEPRINT_LIMITS.projectNameMin, 'Project name must be at least 2 characters')
    .max(BLUEPRINT_LIMITS.projectNameMax, 'Project name must be 100 characters or fewer'),
  websiteUrl: websiteUrlSchema,
  appName: z
    .string()
    .trim()
    .min(BLUEPRINT_LIMITS.appNameMin, 'App name must be at least 2 characters')
    .max(BLUEPRINT_LIMITS.appNameMax, 'App name must be 60 characters or fewer'),
  appDescription: z
    .string()
    .trim()
    .max(BLUEPRINT_LIMITS.appDescriptionMax, 'Description must be 500 characters or fewer'),
  version: z
    .string()
    .trim()
    .regex(BLUEPRINT_LIMITS.versionRegex, 'Version must follow semantic format (e.g. 1.0.0)'),
  packageIdentifier: z
    .string()
    .trim()
    .min(BLUEPRINT_LIMITS.packageIdMin)
    .max(BLUEPRINT_LIMITS.packageIdMax)
    .regex(
      BLUEPRINT_LIMITS.packageIdRegex,
      'Use reverse-domain format in lowercase (e.g. com.company.app)'
    ),
  primaryColor: z.string().regex(BLUEPRINT_LIMITS.hexColorRegex, 'Use 6-digit hex color'),
  secondaryColor: z.string().regex(BLUEPRINT_LIMITS.hexColorRegex, 'Use 6-digit hex color'),
  selectedPlatforms: z
    .array(z.enum(['apk', 'aab', 'ipa', 'exe_installer', 'exe_portable']))
    .min(1, 'Select at least one target platform format')
    .max(5),
});

export const supportTicketSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(BLUEPRINT_LIMITS.ticketSubjectMin, 'Subject must be at least 3 characters')
    .max(BLUEPRINT_LIMITS.ticketSubjectMax, 'Subject must be 150 characters or fewer'),
  message: z
    .string()
    .trim()
    .min(BLUEPRINT_LIMITS.ticketMessageMin, 'Please provide at least 10 characters of detail')
    .max(BLUEPRINT_LIMITS.ticketMessageMax, 'Message must be 2000 characters or fewer'),
  priority: z.enum(['low', 'normal', 'high']),
});

export function validateSafeImageFile(file: File): { valid: boolean; error?: string } {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    return { valid: false, error: 'Only PNG, JPEG, or WebP images are permitted.' };
  }
  const maxBytes = 2 * 1024 * 1024;
  if (file.size > maxBytes) {
    return { valid: false, error: 'Image must be 2 MB or smaller.' };
  }
  return { valid: true };
}
