import type { ChatMessage, Language, MedicalReport, UserProfile } from '../types.ts';

const ACCOUNTS_KEY = 'mediexplain_local_accounts_v1';
const SESSION_KEY = 'mediexplain_active_session_v1';

interface StoredLocalAccount {
  id: string;
  name: string;
  email: string;
  saltHex: string;
  passwordHashHex: string;
  createdAt: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(`${saltHex}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Handle storage quota gracefully
  }
}

export function getSavedSession(): UserProfile | null {
  return readJson<UserProfile | null>(SESSION_KEY, null);
}

export function saveSession(profile: UserProfile | null): void {
  if (!profile) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  writeJson(SESSION_KEY, profile);
}

export async function registerLocalAccount(params: {
  name: string;
  email: string;
  password: string;
}): Promise<UserProfile> {
  const email = params.email.trim().toLowerCase();
  const name = params.name.trim();
  if (!name || !email || params.password.length < 6) {
    throw new Error('Please enter your name, a valid email, and a password of at least 6 characters.');
  }

  const accounts = readJson<StoredLocalAccount[]>(ACCOUNTS_KEY, []);
  if (accounts.some((a) => a.email === email)) {
    throw new Error('An account with this email already exists on this device. Please sign in instead.');
  }

  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);
  const passwordHashHex = await hashPassword(params.password, saltHex);

  const account: StoredLocalAccount = {
    id: `local-${Date.now()}`,
    name,
    email,
    saltHex,
    passwordHashHex,
    createdAt: new Date().toISOString(),
  };

  writeJson(ACCOUNTS_KEY, [...accounts, account]);

  const profile: UserProfile = {
    id: account.id,
    name: account.name,
    email: account.email,
    authProvider: 'local',
    preferredLanguage: 'en',
    seniorMode: false,
  };
  saveSession(profile);
  return profile;
}

export async function loginLocalAccount(params: {
  email: string;
  password: string;
}): Promise<UserProfile> {
  const email = params.email.trim().toLowerCase();
  const accounts = readJson<StoredLocalAccount[]>(ACCOUNTS_KEY, []);
  const account = accounts.find((a) => a.email === email);
  if (!account) {
    throw new Error('No local account found for that email on this device.');
  }

  const candidateHash = await hashPassword(params.password, account.saltHex);
  if (candidateHash !== account.passwordHashHex) {
    throw new Error('Incorrect password. Please try again.');
  }

  const profile: UserProfile = {
    id: account.id,
    name: account.name,
    email: account.email,
    authProvider: 'local',
    preferredLanguage: readJson<Language>(`mediexplain_lang_${account.id}`, 'en'),
    seniorMode: readJson<boolean>(`mediexplain_senior_${account.id}`, false),
  };
  saveSession(profile);
  return profile;
}

export function createGuestProfile(): UserProfile {
  const profile: UserProfile = {
    id: 'guest-demo',
    name: 'Guest Reader',
    email: 'local@device',
    authProvider: 'guest',
    preferredLanguage: readJson<Language>('mediexplain_lang_guest-demo', 'en'),
    seniorMode: readJson<boolean>('mediexplain_senior_guest-demo', false),
  };
  saveSession(profile);
  return profile;
}

function userReportsKey(userId: string): string {
  return `mediexplain_reports_${userId}`;
}

function userHiddenSamplesKey(userId: string): string {
  return `mediexplain_hidden_samples_${userId}`;
}

function userChatKey(userId: string, scopeId: string): string {
  return `mediexplain_chat_${userId}_${scopeId}`;
}

export function loadUserReports(userId: string): MedicalReport[] {
  return readJson<MedicalReport[]>(userReportsKey(userId), []);
}

export function saveUserReports(userId: string, reports: MedicalReport[]): void {
  writeJson(userReportsKey(userId), reports);
}

export function loadHiddenSampleIds(userId: string): string[] {
  return readJson<string[]>(userHiddenSamplesKey(userId), []);
}

export function saveHiddenSampleIds(userId: string, ids: string[]): void {
  writeJson(userHiddenSamplesKey(userId), ids);
}

export function loadChatMessages(userId: string, scopeId: string): ChatMessage[] {
  return readJson<ChatMessage[]>(userChatKey(userId, scopeId), []);
}

export function saveChatMessages(
  userId: string,
  scopeId: string,
  messages: ChatMessage[]
): void {
  writeJson(userChatKey(userId, scopeId), messages.slice(-40));
}

export function saveUserPreferences(
  userId: string,
  prefs: { preferredLanguage: Language; seniorMode: boolean }
): void {
  writeJson(`mediexplain_lang_${userId}`, prefs.preferredLanguage);
  writeJson(`mediexplain_senior_${userId}`, prefs.seniorMode);
}
