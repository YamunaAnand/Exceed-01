export interface EnvAdminConfig {
  memberId: string;
  pin: string;
}

const PLACEHOLDER_VALUES = new Set([
  'MY_ADMIN_MEMBER_ID',
  'MY_ADMIN_PIN',
  'ADMIN_MEMBER_ID',
  'ADMIN_PIN',
]);

function stripInvisibleChars(raw: string): string {
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u2060]/g, '')
    .replace(/\u00A0/g, ' ');
}

function unwrapOuterQuotes(value: string): string {
  let cleaned = value.trim();
  const pairs: ReadonlyArray<readonly [string, string]> = [
    ['"', '"'],
    ["'", "'"],
    ['`', '`'],
    ['“', '”'],
    ['‘', '’'],
    ['\\"', '\\"'],
    ["\\'", "\\'"],
  ];

  let changed = true;
  while (changed) {
    changed = false;
    for (const [open, close] of pairs) {
      if (
        cleaned.length >= open.length + close.length &&
        cleaned.startsWith(open) &&
        cleaned.endsWith(close)
      ) {
        cleaned = cleaned
          .slice(open.length, cleaned.length - close.length)
          .trim();
        changed = true;
        break;
      }
    }
  }
  return cleaned;
}

export function cleanEnvSecret(raw?: string, envKeyName?: string): string {
  if (typeof raw !== 'string') {
    return '';
  }
  let cleaned = unwrapOuterQuotes(stripInvisibleChars(raw));

  if (envKeyName) {
    const escapedKey = envKeyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const prefixPattern = new RegExp(
      `^(?:export\\s+)?${escapedKey}\\s*[:=]\\s*(.+)$`,
      'i'
    );
    const prefixMatch = cleaned.match(prefixPattern);
    if (prefixMatch?.[1]) {
      cleaned = unwrapOuterQuotes(prefixMatch[1]);
    }
  }

  if (!cleaned || PLACEHOLDER_VALUES.has(cleaned.toUpperCase())) {
    return '';
  }
  return cleaned;
}

export function cleanPinInput(raw: string): string {
  return stripInvisibleChars(raw).trim();
}

export function envPinsMatch(inputPin: string, envPin: string): boolean {
  const cleanInput = cleanPinInput(inputPin);
  const cleanTarget = cleanEnvSecret(envPin, 'ADMIN_PIN');
  if (!cleanInput || !cleanTarget) {
    return false;
  }
  if (cleanInput === cleanTarget) {
    return true;
  }
  const compactInput = cleanInput.replace(/\s+/g, '');
  const compactTarget = cleanTarget.replace(/\s+/g, '');
  return compactInput.length > 0 && compactInput === compactTarget;
}

export function normalizeMemberId(raw: string, envKeyName?: string): string {
  return cleanEnvSecret(raw, envKeyName)
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function compactMemberId(raw: string): string {
  return normalizeMemberId(raw).replace(/[^A-Z0-9]/g, '');
}

export function getMemberIdLookupCandidates(raw: string): string[] {
  const normalized = normalizeMemberId(raw);
  if (!normalized) {
    return [];
  }
  const candidates = new Set<string>([normalized]);
  const compact = compactMemberId(normalized);
  if (compact) {
    candidates.add(compact);
    const alphaNumMatch = compact.match(/^([A-Z]+)(\d+)$/);
    if (alphaNumMatch) {
      candidates.add(`${alphaNumMatch[1]}-${alphaNumMatch[2]}`);
    }
  }
  return Array.from(candidates);
}

export function memberIdsMatch(inputId: string, targetId: string): boolean {
  const a = normalizeMemberId(inputId);
  const b = normalizeMemberId(targetId);
  if (!a || !b) {
    return false;
  }
  if (a === b) {
    return true;
  }
  const compactA = compactMemberId(a);
  const compactB = compactMemberId(b);
  return compactA.length >= 2 && compactA === compactB;
}

export function parseEnvAdminConfig(
  env: Record<string, string | undefined>
): EnvAdminConfig | null {
  const memberId = normalizeMemberId(
    env.ADMIN_MEMBER_ID ?? '',
    'ADMIN_MEMBER_ID'
  );
  const pin = cleanEnvSecret(env.ADMIN_PIN, 'ADMIN_PIN');
  if (!memberId || !pin) {
    return null;
  }
  return { memberId, pin };
}
