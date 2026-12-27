import { IWebRTCCall } from '../webrtc/interfaces';
import type { IVertoOptions } from './interfaces';
import logger from './logger';

export interface IStoredActiveCall {
  id: IWebRTCCall['id'];
  customHeaders: IWebRTCCall['options']['customHeaders'];
  /**
   * Per-call remote media element, persisted **only** when it was supplied as
   * a `string` (element id — the form `findElementByType` resolves via
   * `document.getElementById`). DOM `HTMLMediaElement` instances and `Function`
   * resolvers are NOT serializable and cannot survive a page reload, so they
   * are intentionally omitted (VSDK-316 security constraints keep host objects
   * out of sessionStorage). On attach-recovery after a reload, the SDK restores
   * this id onto the recovered call so the app's new page can re-resolve the
   * element by id. When omitted, the call falls back to the session-level
   * `client.remoteElement`.
   */
  remoteElement?: string;
  /**
   * Per-call local media element — mirrors {@link remoteElement} but for the
   * local stream preview. Same string-only persistence constraint.
   */
  localElement?: string;
  /** True when the call was held when the marker was written (page-reload recovery). */
  wasHeld?: boolean;
  /** Evaluated relay policy for page-refresh recovery. */
  forceRelayCandidate: boolean;
}
export interface IStoredActiveCalls {
  sessionId: string;
  calls: IStoredActiveCall[];
  storedAt: number;
}

const STORAGE_KEY = 'telnyx-voice-sdk-id';
const CANARY_RTC_SERVER_STORAGE_KEY = 'telnyx-voice-sdk-id-canary-rtc-server';
const REGION_STORAGE_KEY = 'telnyx-voice-sdk-id-region';
const SESSION_ID_STORAGE_KEY = 'telnyx-voice-sdk-session-id';
const SESSION_ID_STORED_AT_STORAGE_KEY =
  'telnyx-voice-sdk-session-id-stored-at';
const SESSION_ID_SCOPED_KEY_PREFIX = `${SESSION_ID_STORAGE_KEY}:`;
const SESSION_ID_STORED_AT_SCOPED_KEY_PREFIX = `${SESSION_ID_STORED_AT_STORAGE_KEY}:`;
const ACTIVE_CALLS_STORAGE_KEY = 'telnyx-voice-sdk-active-calls';

export const RECONNECT_SESSION_ID_MAX_AGE_MS = 90 * 1000;
export const RECOVERY_MARKER_MAX_AGE_MS = 15 * 60 * 1000;

const JWT_VOLATILE_CLAIMS = new Set(['exp', 'iat', 'nbf', 'jti']);

function toHex32(value: number): string {
  return ('00000000' + (value >>> 0).toString(16)).slice(-8);
}

/**
 * Synchronous, deterministic 64-bit non-cryptographic hash (two 32-bit lanes,
 * cyrb53-style) rendered as 16 lowercase hex characters.
 * Used strictly for sessionStorage key scoping and obfuscation (VSDK-316 keeps
 * raw credentials and tokens out of sessionStorage), NOT for security.
 */
function hashScope(input: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return toHex32(h2) + toHex32(h1);
}

function decodeBase64UrlUtf8(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const mod = normalized.length % 4;
    if (mod === 1) return null;
    const padded = mod === 0 ? normalized : normalized + '===='.slice(mod);
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(padded)) return null;

    let binary: string;
    if (typeof atob === 'function') {
      binary = atob(padded);
    } else if (typeof Buffer !== 'undefined') {
      return Buffer.from(padded, 'base64').toString('utf8');
    } else {
      return null;
    }

    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    }

    let percentEncoded = '';
    for (let i = 0; i < bytes.length; i++) {
      percentEncoded += '%' + ('00' + bytes[i].toString(16)).slice(-2);
    }
    return decodeURIComponent(percentEncoded);
  } catch {
    return null;
  }
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return value === undefined ? 'null' : JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJson(item)).join(',') + ']';
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const entries: string[] = [];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (record[key] === undefined) continue;
    entries.push(JSON.stringify(key) + ':' + canonicalJson(record[key]));
  }
  return '{' + entries.join(',') + '}';
}

function getStableJwtClaimsIdentity(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;

  const decoded = decodeBase64UrlUtf8(parts[1]);
  if (!decoded) return null;

  try {
    const payload = JSON.parse(decoded);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return null;
    }
    const stableKeys = Object.keys(payload).filter(
      (key) => !JWT_VOLATILE_CLAIMS.has(key)
    );
    if (stableKeys.length === 0) return null;

    const stablePayload: Record<string, unknown> = {};
    for (let i = 0; i < stableKeys.length; i++) {
      stablePayload[stableKeys[i]] = payload[stableKeys[i]];
    }
    return canonicalJson(stablePayload);
  } catch {
    return null;
  }
}

/**
 * Derives an opaque, deterministic credential identity from session options so
 * stored reconnect session ids are scoped per credential and never inherited by
 * a client authenticating with different credentials (issue #841).
 *
 * Precedence:
 * 1. `login` (SIP username)
 * 2. `login_token` (JWT payload excluding volatile `exp`/`iat`/`nbf`/`jti`,
 *    falling back to the full token string if not a decodable JWT or lacking
 *    stable claims)
 * 3. `anonymous_login` (`target_type` + `target_id`)
 * 4. `null` when unknown (preserves legacy unscoped storage behavior)
 *
 * Always returns a hashed opaque string (or `null`) so raw logins, tokens, and
 * JWT claims are never persisted in sessionStorage (VSDK-316).
 */
export function getReconnectCredentialIdentity(
  options?: Pick<
    IVertoOptions,
    'login' | 'login_token' | 'anonymous_login'
  > | null
): string | null {
  if (!options) return null;

  if (typeof options.login === 'string' && options.login.length > 0) {
    return hashScope(`login:${options.login}`);
  }

  if (
    typeof options.login_token === 'string' &&
    options.login_token.length > 0
  ) {
    const stableClaims = getStableJwtClaimsIdentity(options.login_token);
    if (stableClaims !== null) {
      return hashScope(`jwt:${stableClaims}`);
    }
    return hashScope(`token:${options.login_token}`);
  }

  const anon = options.anonymous_login;
  if (
    anon &&
    typeof anon.target_type === 'string' &&
    anon.target_type.length > 0 &&
    typeof anon.target_id === 'string' &&
    anon.target_id.length > 0
  ) {
    return hashScope(
      `anon:${JSON.stringify([anon.target_type, anon.target_id])}`
    );
  }

  return null;
}

function getSessionIdStorageKeys(credentialIdentity?: string | null): {
  sessionIdKey: string;
  storedAtKey: string;
} {
  if (!credentialIdentity) {
    return {
      sessionIdKey: SESSION_ID_STORAGE_KEY,
      storedAtKey: SESSION_ID_STORED_AT_STORAGE_KEY,
    };
  }
  // Hash even caller-provided identifiers so raw credentials never appear in
  // sessionStorage key names (VSDK-316). Known identities intentionally do not
  // fall back to the legacy unscoped key because its owner is unknown (#841).
  const scope = hashScope(credentialIdentity);
  return {
    sessionIdKey: `${SESSION_ID_SCOPED_KEY_PREFIX}${scope}`,
    storedAtKey: `${SESSION_ID_STORED_AT_SCOPED_KEY_PREFIX}${scope}`,
  };
}

function getReconnectSessionIdStoredAt(
  credentialIdentity?: string | null
): number | null {
  const { storedAtKey } = getSessionIdStorageKeys(credentialIdentity);
  const raw = sessionStorage.getItem(storedAtKey);
  if (raw === null || raw === '') return null;
  const storedAt = Number(raw);
  return Number.isFinite(storedAt) ? storedAt : null;
}

export function isReconnectSessionIdFresh(
  now = Date.now(),
  credentialIdentity?: string | null
): boolean {
  const storedAt = getReconnectSessionIdStoredAt(credentialIdentity);
  return storedAt !== null && now - storedAt <= RECONNECT_SESSION_ID_MAX_AGE_MS;
}

export function getReconnectToken(): string | null {
  const token = sessionStorage.getItem(STORAGE_KEY);
  return token;
}

export function getReconnectTokenCanaryRtcServer(): boolean | undefined {
  const value = safeGetItem(CANARY_RTC_SERVER_STORAGE_KEY);
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

/**
 * The `region` the session was pinned to when the stored voice_sdk_id was
 * issued, or `null` when it was issued on the default (unpinned) host. The
 * token identifies a media server chosen for that region, so a session pinned
 * to another region must not present it.
 */
export function getReconnectTokenRegion(): string | null {
  return safeGetItem(REGION_STORAGE_KEY) || null;
}

export function setReconnectToken(
  token: string,
  useCanaryRtcServer?: boolean,
  region?: string | null
): void {
  sessionStorage.setItem(STORAGE_KEY, token);
  if (typeof useCanaryRtcServer === 'boolean') {
    sessionStorage.setItem(
      CANARY_RTC_SERVER_STORAGE_KEY,
      String(useCanaryRtcServer)
    );
  } else {
    sessionStorage.removeItem(CANARY_RTC_SERVER_STORAGE_KEY);
  }
  if (typeof region === 'string' && region !== '') {
    sessionStorage.setItem(REGION_STORAGE_KEY, region);
  } else {
    sessionStorage.removeItem(REGION_STORAGE_KEY);
  }
}

export function getReconnectSessionId(
  now = Date.now(),
  credentialIdentity?: string | null
): string | null {
  const { sessionIdKey, storedAtKey } =
    getSessionIdStorageKeys(credentialIdentity);
  const sessionId = sessionStorage.getItem(sessionIdKey);
  if (!sessionId) return null;

  if (!isReconnectSessionIdFresh(now, credentialIdentity)) {
    sessionStorage.removeItem(sessionIdKey);
    sessionStorage.removeItem(storedAtKey);
    return null;
  }

  return sessionId;
}

export function setReconnectSessionId(
  sessionId: string,
  storedAt = Date.now(),
  credentialIdentity?: string | null
): void {
  const { sessionIdKey, storedAtKey } =
    getSessionIdStorageKeys(credentialIdentity);
  sessionStorage.setItem(sessionIdKey, sessionId);
  sessionStorage.setItem(storedAtKey, String(storedAt));
}

export function clearReconnectToken(): void {
  sessionStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem(CANARY_RTC_SERVER_STORAGE_KEY);
  sessionStorage.removeItem(REGION_STORAGE_KEY);
  sessionStorage.removeItem(SESSION_ID_STORAGE_KEY);
  sessionStorage.removeItem(SESSION_ID_STORED_AT_STORAGE_KEY);

  // Also clear all credential-scoped session-id keys so clearReconnectToken()
  // continues to force a fresh session across the tab. Collect keys first so
  // removal does not shift indices while iterating sessionStorage.
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (
        key &&
        (key.startsWith(SESSION_ID_SCOPED_KEY_PREFIX) ||
          key.startsWith(SESSION_ID_STORED_AT_SCOPED_KEY_PREFIX))
      ) {
        keysToRemove.push(key);
      }
    }
    for (let i = 0; i < keysToRemove.length; i++) {
      sessionStorage.removeItem(keysToRemove[i]);
    }
  } catch (err) {
    logger.debug(
      `clearReconnectToken scoped cleanup failed: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}

function safeGetItem(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch (err) {
    logger.debug(
      `safeGetItem('${key}') failed: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch (err) {
    // sessionStorage may be unavailable (private mode, disabled storage).
    // Fail silently — recovery detection is a best-effort feature.
    logger.info(
      `safeSetItem('${key}') failed: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}

function safeRemoveItem(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch (err) {
    logger.debug(
      `safeRemoveItem('${key}') failed: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}

// ── Active-calls recovery marker helpers ────────────────────────────────

/**
 * Remove the persisted active-calls recovery marker (single key).
 */
export function clearActiveCallsRecoveryMarker(): void {
  safeRemoveItem(ACTIVE_CALLS_STORAGE_KEY);
}

/**
 * Read the persisted active-calls recovery marker. Returns the saved
 * {@link IStoredActiveCalls} record, or `null` when nothing is stored,
 * storage is unavailable, the payload is malformed, or the marker is
 * older than {@link RECOVERY_MARKER_MAX_AGE_MS}.
 *
 * This is a **peek** (non-consuming) read — the marker remains in storage so
 * that multiple consumers within the same reconnect/page-load cycle can read
 * it. In particular the page-reload recovery flow sends `reattached_sessions`
 * (clientReady) and then `telnyx_rtc.attach` as separate messages; the Attach
 * handler must still be able to read the marker to restore per-call media
 * elements after the `reattached_sessions` handler has already inspected it.
 * The marker is kept in sessionStorage until it is explicitly cleared by
 * {@link clearActiveCallsRecoveryMarker}, overwritten by
 * {@link setActiveCallsRecoveryMarker}, or invalidated by staleness here.
 * Callers that need at-most-once semantics (e.g. the `reattached_sessions`
 * notification handler) must clear explicitly after processing.
 */
export function getActiveCallsRecoveryMarker(
  now = Date.now()
): IStoredActiveCalls | null {
  const raw = safeGetItem(ACTIVE_CALLS_STORAGE_KEY);

  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as IStoredActiveCalls;

    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.calls)) {
      logger.debug(
        'Active-calls recovery marker payload was malformed — discarded.'
      );
      clearActiveCallsRecoveryMarker();
      return null;
    }

    const storedAt = Number(parsed.storedAt);
    if (
      !Number.isFinite(storedAt) ||
      now - storedAt > RECOVERY_MARKER_MAX_AGE_MS
    ) {
      logger.debug(
        'Active-calls recovery marker was stale or had an invalid timestamp — discarded.'
      );
      clearActiveCallsRecoveryMarker();
      return null;
    }

    if (parsed.calls.length === 0) {
      logger.debug(
        'Active-calls recovery marker had no call records — discarded.'
      );
      clearActiveCallsRecoveryMarker();
      return null;
    }

    return parsed;
  } catch (err) {
    logger.debug(
      `Active-calls recovery marker JSON parse failed — discarded: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    clearActiveCallsRecoveryMarker();
    return null;
  }
}

/**
 * Persist the active-call recovery marker — a narrow projection of each
 * active Call (only `id` plus optional `options.telnyxSessionId` /
 * `options.telnyxCallControlId` correlation identifiers) — before page
 * unload, along with the sessid that was active at save time. Stored as a
 * single JSON blob under a single sessionStorage key. Writes are wrapped in
 * try/catch so a blocked/unavailable `sessionStorage` silently no-ops,
 * matching the safety pattern of the reconnect-token helpers.
 *
 * Persisting only the narrow projection (rather than the full `Call`) keeps
 * credentials, tokens, SDP, ICE/TURN secrets, custom header values, and
 * non-serializable host objects (`localStream`, `remoteStream`, `RTCPeerConnection`)
 * out of `sessionStorage` (VSDK-316 security constraints).
 */
export function setActiveCallsRecoveryMarker(
  calls: IStoredActiveCall[],
  sessionId: string,
  storedAt = Date.now()
): void {
  if (!Array.isArray(calls) || calls.length === 0) {
    // Defensive: never persist an empty marker — a future reload would have
    // nothing to compare and the entry would be dead state.
    clearActiveCallsRecoveryMarker();
    return;
  }
  const payload: IStoredActiveCalls = {
    sessionId,
    calls,
    storedAt,
  };
  safeSetItem(ACTIVE_CALLS_STORAGE_KEY, JSON.stringify(payload));
}
