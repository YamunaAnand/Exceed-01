export type CohortMemberRole = 'student' | 'teacher';

export interface BatchMemberDraft {
  memberId: string;
  name: string;
  role: CohortMemberRole;
  pin: string;
}

export interface IssuedCredential {
  memberId: string;
  name: string;
  role: CohortMemberRole;
  pin: string;
  action: 'created' | 'reset';
}

export function getRoleIdPrefix(role: CohortMemberRole): string {
  return role === 'teacher' ? 'TCH' : 'STU';
}

export function generateNextMemberId(
  role: CohortMemberRole,
  existingMemberIds: string[]
): string {
  const prefix = getRoleIdPrefix(role);
  const pattern = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  let maxNumber = 100;

  for (const rawId of existingMemberIds) {
    const match = rawId.trim().match(pattern);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNumber) {
        maxNumber = parsed;
      }
    }
  }

  const nextNum = maxNumber + 1;
  return `${prefix}-${String(nextNum).padStart(3, '0')}`;
}

function getRandomDigit(): number {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.getRandomValues) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / 10) * 10;
    let value = 0;
    do {
      cryptoApi.getRandomValues(buf);
      value = buf[0];
    } while (value >= limit);
    return value % 10;
  }
  return Math.floor(Math.random() * 10);
}

function isTrivialPin(pin: string): boolean {
  if (new Set(pin.split('')).size <= 1) {
    return true;
  }
  const ascending = '01234567890';
  const descending = '98765432109';
  return ascending.includes(pin) || descending.includes(pin);
}

export function generateNumericPin(length = 4): string {
  const targetLen = Math.max(4, Math.min(8, Math.floor(length)));
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let pin = '';
    for (let i = 0; i < targetLen; i += 1) {
      pin += String(getRandomDigit());
    }
    if (!isTrivialPin(pin)) {
      return pin;
    }
  }
  return '4829';
}

export function generateBatchMemberDrafts(options: {
  role: CohortMemberRole;
  count: number;
  existingMemberIds: string[];
  namesText?: string;
  pinMode: 'random' | 'shared';
  sharedPin?: string;
}): BatchMemberDraft[] {
  const safeCount = Math.max(1, Math.min(50, Math.floor(options.count || 1)));
  const parsedNames = (options.namesText || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const takenIds = [...options.existingMemberIds];
  const drafts: BatchMemberDraft[] = [];

  for (let i = 0; i < safeCount; i += 1) {
    const nextId = generateNextMemberId(options.role, takenIds);
    takenIds.push(nextId);

    const suffix = nextId.split('-')[1] || String(i + 1);
    const defaultName =
      options.role === 'teacher' ? `Teacher ${suffix}` : `Student ${suffix}`;
    const name = parsedNames[i] && parsedNames[i].length >= 2
      ? parsedNames[i]
      : defaultName;

    const pin =
      options.pinMode === 'shared' && options.sharedPin?.trim()
        ? options.sharedPin.trim()
        : generateNumericPin(4);

    drafts.push({
      memberId: nextId,
      name,
      role: options.role,
      pin,
    });
  }

  return drafts;
}

function escapeCsvCell(value: string): string {
  const safeValue = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

export function formatCredentialsCsv(entries: IssuedCredential[]): string {
  const header = ['Member ID', 'Name', 'Role', 'PIN', 'Status'];
  const rows = entries.map((entry) =>
    [
      escapeCsvCell(entry.memberId),
      escapeCsvCell(entry.name),
      escapeCsvCell(entry.role),
      escapeCsvCell(entry.pin),
      escapeCsvCell(entry.action === 'reset' ? 'PIN Reset' : 'Created'),
    ].join(',')
  );
  return [header.join(','), ...rows].join('\n');
}

export function formatCredentialsText(entries: IssuedCredential[]): string {
  return entries
    .map(
      (entry) =>
        `${entry.memberId} | ${entry.name} | ${entry.role} | PIN: ${entry.pin}`
    )
    .join('\n');
}
