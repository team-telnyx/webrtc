import {
  clearReconnectToken,
  getReconnectCredentialIdentity,
  getReconnectSessionId,
  getReconnectToken,
  getReconnectTokenCanaryRtcServer,
  getReconnectTokenRegion,
  isReconnectSessionIdFresh,
  RECONNECT_SESSION_ID_MAX_AGE_MS,
  setReconnectSessionId,
  setReconnectToken,
  getActiveCallsRecoveryMarker,
  setActiveCallsRecoveryMarker,
  clearActiveCallsRecoveryMarker,
  RECOVERY_MARKER_MAX_AGE_MS,
  type IStoredActiveCall,
} from '../util/reconnect';
import Verto from '..';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Connection = require('../services/Connection');

const ACTIVE_CALLS_KEY = 'telnyx-voice-sdk-active-calls';

// Helper to cast a plain object to the narrow persisted shape for tests.
// The marker helpers serialize via JSON.stringify, so the input only needs
// to be JSON-serializable.
const asStoredCall = (obj: Record<string, unknown>) =>
  obj as unknown as IStoredActiveCall;

describe('reconnect token storage', () => {
  it('remembers the pinned region the voice_sdk_id was issued under and clears it with the token', () => {
    setReconnectToken('voice-sdk-id', undefined, 'me');
    expect(getReconnectTokenRegion()).toBe('me');

    setReconnectToken('voice-sdk-id', true);
    expect(getReconnectTokenRegion()).toBeNull();

    setReconnectToken('voice-sdk-id', undefined, 'us-central');
    expect(getReconnectTokenRegion()).toBe('us-central');

    clearReconnectToken();
    expect(getReconnectTokenRegion()).toBeNull();
  });

  it('keeps the voice_sdk_id available across page unloads in the browser session', () => {
    setReconnectToken('voice-sdk-id');

    window.dispatchEvent(new Event('beforeunload'));

    expect(getReconnectToken()).toBe('voice-sdk-id');

    clearReconnectToken();
  });

  it('keeps the previous sessid available for reconnect login and clears it with the token', () => {
    setReconnectToken('voice-sdk-id');
    setReconnectSessionId('previous-sessid');

    expect(getReconnectToken()).toBe('voice-sdk-id');
    expect(getReconnectSessionId()).toBe('previous-sessid');

    clearReconnectToken();

    expect(getReconnectToken()).toBeNull();
    expect(getReconnectSessionId()).toBeNull();
  });

  it.each([true, false])(
    'keeps the canary=%s routing association with voice_sdk_id across a page refresh',
    (useCanaryRtcServer) => {
      setReconnectToken('voice-sdk-id', useCanaryRtcServer);

      window.dispatchEvent(new Event('beforeunload'));

      expect(getReconnectToken()).toBe('voice-sdk-id');
      expect(getReconnectTokenCanaryRtcServer()).toBe(useCanaryRtcServer);

      clearReconnectToken();
    }
  );

  it.each([true, false])(
    'restores the canary=%s routing association on a new session after page refresh',
    (useCanaryRtcServer) => {
      setReconnectToken('voice-sdk-id', useCanaryRtcServer);

      const refreshedSession = new Verto({
        host: 'example.telnyx.com',
        login: 'login',
        password: 'password',
        useCanaryRtcServer,
      });

      expect(refreshedSession.reconnectTokenCanaryRtcServer).toBe(
        useCanaryRtcServer
      );
      clearReconnectToken();
    }
  );

  it('clears the session-level canary routing association with voice_sdk_id', () => {
    setReconnectToken('voice-sdk-id', true);
    const session = new Verto({
      host: 'example.telnyx.com',
      login: 'login',
      password: 'password',
      useCanaryRtcServer: true,
    });

    session.clearReconnectToken();

    expect(session.reconnectTokenCanaryRtcServer).toBeUndefined();
    expect(getReconnectTokenCanaryRtcServer()).toBeUndefined();
  });

  it('clears the persisted canary routing association with voice_sdk_id', () => {
    setReconnectToken('voice-sdk-id', true);

    clearReconnectToken();

    expect(getReconnectTokenCanaryRtcServer()).toBeUndefined();
  });

  it('expires the previous sessid after 90 seconds', () => {
    setReconnectSessionId('previous-sessid', 1000);

    expect(getReconnectSessionId(1000 + RECONNECT_SESSION_ID_MAX_AGE_MS)).toBe(
      'previous-sessid'
    );
    expect(
      getReconnectSessionId(1001 + RECONNECT_SESSION_ID_MAX_AGE_MS)
    ).toBeNull();
  });

  it('does not let a client with a different credential inherit a stored reconnect sessid', async () => {
    clearReconnectToken();
    Connection.mockSend.mockClear();

    const clientA = new Verto({
      host: 'example.telnyx.com',
      login: 'credential-a',
      password: 'password-a',
    });
    clientA.connection = Connection.default();

    Connection.mockResponse.mockImplementationOnce(() =>
      JSON.parse(
        '{"jsonrpc":"2.0","id":77,"result":{"message":"logged in","sessid":"sessid-a"}}'
      )
    );
    await clientA.login();

    // Simulate sticky voice_sdk_id already present in sessionStorage from client A.
    setReconnectToken('voice-sdk-id');

    const clientB = new Verto({
      host: 'example.telnyx.com',
      login: 'credential-b',
      password: 'password-b',
    });
    clientB.connection = Connection.default();

    Connection.mockResponse.mockImplementationOnce(() =>
      JSON.parse(
        '{"jsonrpc":"2.0","id":78,"result":{"message":"logged in","sessid":"sessid-b"}}'
      )
    );
    await clientB.login();

    const { request: loginRequestB } = Connection.mockSend.mock.calls[1][0];
    expect(loginRequestB.method).toBe('login');
    expect(loginRequestB.params.sessid).toBeUndefined();

    // A reloaded client with credential A still resumes its own sessid.
    const clientAReloaded = new Verto({
      host: 'example.telnyx.com',
      login: 'credential-a',
      password: 'password-a',
    });
    clientAReloaded.connection = Connection.default();

    Connection.mockResponse.mockImplementationOnce(() =>
      JSON.parse(
        '{"jsonrpc":"2.0","id":79,"result":{"message":"logged in","sessid":"sessid-a"}}'
      )
    );
    await clientAReloaded.login();

    const { request: loginRequestAReloaded } =
      Connection.mockSend.mock.calls[2][0];
    expect(loginRequestAReloaded.params.sessid).toBe('sessid-a');

    clearReconnectToken();
  });

  it('does not reuse the previous in-memory sessid after switching credentials via login({ creds })', async () => {
    clearReconnectToken();
    Connection.mockSend.mockClear();

    const client = new Verto({
      host: 'example.telnyx.com',
      login: 'credential-a',
      password: 'password-a',
    });
    client.connection = Connection.default();

    Connection.mockResponse.mockImplementationOnce(() =>
      JSON.parse(
        '{"jsonrpc":"2.0","id":80,"result":{"message":"logged in","sessid":"sessid-a"}}'
      )
    );
    await client.login();
    expect(client.sessionid).toBe('sessid-a');

    setReconnectToken('voice-sdk-id');

    Connection.mockResponse.mockImplementationOnce(() =>
      JSON.parse(
        '{"jsonrpc":"2.0","id":81,"result":{"message":"logged in","sessid":"sessid-b"}}'
      )
    );
    await client.login({
      creds: { login: 'credential-b', password: 'password-b' },
    });

    const { request: switchRequest } = Connection.mockSend.mock.calls[1][0];
    expect(switchRequest.params.login).toBe('credential-b');
    expect(switchRequest.params.sessid).toBeUndefined();

    clearReconnectToken();
  });

  it('sends credential B stored sessid instead of credential A in-memory sessid when switching via login({ creds }) while B has a fresh stored sessid', async () => {
    clearReconnectToken();
    Connection.mockSend.mockClear();

    const client = new Verto({
      host: 'example.telnyx.com',
      login: 'credential-a',
      password: 'password-a',
    });
    client.connection = Connection.default();

    Connection.mockResponse.mockImplementationOnce(() =>
      JSON.parse(
        '{"jsonrpc":"2.0","id":82,"result":{"message":"logged in","sessid":"sessid-a"}}'
      )
    );
    await client.login();
    expect(client.sessionid).toBe('sessid-a');

    // Another client in the same tab has persisted a fresh scoped sessid for B.
    const identityB = getReconnectCredentialIdentity({
      login: 'credential-b',
    });
    setReconnectToken('voice-sdk-id');
    setReconnectSessionId('sessid-b-stored', undefined, identityB);

    Connection.mockResponse.mockImplementationOnce(() =>
      JSON.parse(
        '{"jsonrpc":"2.0","id":83,"result":{"message":"logged in","sessid":"sessid-b-stored"}}'
      )
    );
    await client.login({
      creds: { login: 'credential-b', password: 'password-b' },
    });

    const { request: switchRequest } = Connection.mockSend.mock.calls[1][0];
    expect(switchRequest.params.login).toBe('credential-b');
    expect(switchRequest.params.reconnection).toBe(true);
    expect(switchRequest.params.sessid).toBe('sessid-b-stored');
    expect(client.sessionid).toBe('sessid-b-stored');

    clearReconnectToken();
  });
});

describe('credential-scoped reconnect session id storage', () => {
  const makeJwt = (payload: Record<string, unknown>): string => {
    const encodeBase64Url = (obj: unknown): string =>
      Buffer.from(JSON.stringify(obj), 'utf8')
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    return `${encodeBase64Url({ alg: 'HS256', typ: 'JWT' })}.${encodeBase64Url(
      payload
    )}.sig`;
  };

  afterEach(() => {
    sessionStorage.clear();
  });

  it('isolates stored session ids by credential identity and reads back for the same identity', () => {
    const idA = getReconnectCredentialIdentity({ login: 'alice@sip.telnyx' });
    const idB = getReconnectCredentialIdentity({ login: 'bob@sip.telnyx' });

    expect(idA).not.toBeNull();
    expect(idB).not.toBeNull();
    expect(idA).not.toBe(idB);

    setReconnectSessionId('sess-a', 1000, idA);

    expect(getReconnectSessionId(1000, idA)).toBe('sess-a');
    expect(getReconnectSessionId(1000, idB)).toBeNull();
    expect(isReconnectSessionIdFresh(1000, idA)).toBe(true);
    expect(isReconnectSessionIdFresh(1000, idB)).toBe(false);
  });

  it('holds distinct session ids for two identities simultaneously without clobbering', () => {
    const idA = getReconnectCredentialIdentity({ login: 'user-a' });
    const idB = getReconnectCredentialIdentity({ login: 'user-b' });

    setReconnectSessionId('sess-a', 1000, idA);
    setReconnectSessionId('sess-b', 2000, idB);

    expect(getReconnectSessionId(2000, idA)).toBe('sess-a');
    expect(getReconnectSessionId(2000, idB)).toBe('sess-b');
  });

  it('does not let a known identity inherit a legacy unscoped session id', () => {
    setReconnectSessionId('legacy-sess', 1000);
    const idA = getReconnectCredentialIdentity({ login: 'user-a' });

    expect(getReconnectSessionId(1000, idA)).toBeNull();
    expect(isReconnectSessionIdFresh(1000, idA)).toBe(false);
    // Legacy callers with null/omitted identity keep reading the legacy key.
    expect(getReconnectSessionId(1000, null)).toBe('legacy-sess');
    expect(getReconnectSessionId(1000)).toBe('legacy-sess');
  });

  it('applies the 90-second expiry independently per scoped identity', () => {
    const idA = getReconnectCredentialIdentity({ login: 'user-a' });
    const idB = getReconnectCredentialIdentity({ login: 'user-b' });

    setReconnectSessionId('sess-a', 1000, idA);
    setReconnectSessionId('sess-b', 50000, idB);

    const afterAExpires = 1001 + RECONNECT_SESSION_ID_MAX_AGE_MS;
    expect(
      getReconnectSessionId(1000 + RECONNECT_SESSION_ID_MAX_AGE_MS, idA)
    ).toBe('sess-a');
    expect(getReconnectSessionId(afterAExpires, idA)).toBeNull();
    expect(isReconnectSessionIdFresh(afterAExpires, idA)).toBe(false);
    expect(getReconnectSessionId(afterAExpires, idB)).toBe('sess-b');
    expect(isReconnectSessionIdFresh(afterAExpires, idB)).toBe(true);
  });

  it('never stores raw logins, tokens, or JWT claims in sessionStorage', () => {
    const secretLogin = 'sensitive-sip-user-42';
    const secretSub = 'secret-jwt-subject-99';
    const rawToken = 'opaque-secret-token-value';
    const jwt = makeJwt({ sub: secretSub, exp: 9999999999 });

    setReconnectSessionId(
      'sess-1',
      1000,
      getReconnectCredentialIdentity({ login: secretLogin })
    );
    setReconnectSessionId(
      'sess-2',
      1000,
      getReconnectCredentialIdentity({ login_token: jwt })
    );
    setReconnectSessionId(
      'sess-3',
      1000,
      getReconnectCredentialIdentity({ login_token: rawToken })
    );
    // Even if a caller passes a raw identifier directly, it is hashed.
    setReconnectSessionId('sess-4', 1000, 'direct-raw-secret');

    const dumped = Object.keys(sessionStorage)
      .map((k) => `${k}=${sessionStorage.getItem(k)}`)
      .join('\n');

    expect(dumped).not.toContain(secretLogin);
    expect(dumped).not.toContain(secretSub);
    expect(dumped).not.toContain(rawToken);
    expect(dumped).not.toContain('direct-raw-secret');
  });

  it('clears both legacy and all scoped session-id keys on clearReconnectToken without removing unrelated keys', () => {
    const idA = getReconnectCredentialIdentity({ login: 'user-a' });
    const idB = getReconnectCredentialIdentity({ login: 'user-b' });

    sessionStorage.setItem('app-unrelated-key', 'keep-me');
    setReconnectToken('voice-sdk-id');
    setReconnectSessionId('legacy-sess', 1000);
    setReconnectSessionId('sess-a', 1000, idA);
    setReconnectSessionId('sess-b', 1000, idB);

    clearReconnectToken();

    expect(getReconnectToken()).toBeNull();
    expect(getReconnectSessionId(1000)).toBeNull();
    expect(getReconnectSessionId(1000, idA)).toBeNull();
    expect(getReconnectSessionId(1000, idB)).toBeNull();
    expect(sessionStorage.getItem('app-unrelated-key')).toBe('keep-me');
    const remainingSdkSessionKeys = Object.keys(sessionStorage).filter((k) =>
      k.startsWith('telnyx-voice-sdk-session-id')
    );
    expect(remainingSdkSessionKeys).toEqual([]);
  });

  describe('getReconnectCredentialIdentity', () => {
    it('derives stable identity from login', () => {
      const id1 = getReconnectCredentialIdentity({ login: 'alice' });
      const id2 = getReconnectCredentialIdentity({ login: 'alice' });
      const id3 = getReconnectCredentialIdentity({ login: 'bob' });

      expect(id1).not.toBeNull();
      expect(id1).toBe(id2);
      expect(id1).not.toBe(id3);
      expect(id1).not.toContain('alice');
    });

    it('derives the same identity for refreshed JWTs with different volatile claims or key order', () => {
      const jwt1 = makeJwt({
        sub: 'cred-123',
        iss: 'telnyx',
        meta: { b: 2, a: 1 },
        exp: 1700000100,
        iat: 1700000000,
        nbf: 1700000000,
        jti: 'token-1',
      });
      const jwt2 = makeJwt({
        jti: 'token-2',
        exp: 1700009999,
        iat: 1700005000,
        nbf: 1700005000,
        iss: 'telnyx',
        meta: { a: 1, b: 2 },
        sub: 'cred-123',
      });

      const id1 = getReconnectCredentialIdentity({ login_token: jwt1 });
      const id2 = getReconnectCredentialIdentity({ login_token: jwt2 });

      expect(id1).not.toBeNull();
      expect(id1).toBe(id2);
    });

    it('derives different identities for JWTs with different credential claims', () => {
      const jwtA = makeJwt({ sub: 'cred-a', exp: 1700000100 });
      const jwtB = makeJwt({ sub: 'cred-b', exp: 1700000100 });

      const idA = getReconnectCredentialIdentity({ login_token: jwtA });
      const idB = getReconnectCredentialIdentity({ login_token: jwtB });

      expect(idA).not.toBeNull();
      expect(idB).not.toBeNull();
      expect(idA).not.toBe(idB);
    });

    it('handles UTF-8 and base64url payloads in JWTs without throwing', () => {
      const jwtUtf8A = makeJwt({ sub: 'usuário-🚀-1', exp: 100 });
      const jwtUtf8B = makeJwt({ sub: 'usuário-🚀-1', exp: 200 });
      const jwtUtf8Other = makeJwt({ sub: 'usuário-🚀-2', exp: 100 });

      const idA = getReconnectCredentialIdentity({ login_token: jwtUtf8A });
      const idB = getReconnectCredentialIdentity({ login_token: jwtUtf8B });
      const idOther = getReconnectCredentialIdentity({
        login_token: jwtUtf8Other,
      });

      expect(idA).not.toBeNull();
      expect(idA).toBe(idB);
      expect(idA).not.toBe(idOther);
    });

    it('falls back to hashing the whole token for JWTs with only volatile claims or non-JWT tokens', () => {
      const volatileOnlyA = makeJwt({ exp: 100, iat: 50, jti: 'a' });
      const volatileOnlyB = makeJwt({ exp: 200, iat: 150, jti: 'b' });

      const idVolA = getReconnectCredentialIdentity({
        login_token: volatileOnlyA,
      });
      const idVolB = getReconnectCredentialIdentity({
        login_token: volatileOnlyB,
      });
      expect(idVolA).not.toBeNull();
      expect(idVolB).not.toBeNull();
      expect(idVolA).not.toBe(idVolB);

      const nonJwt1 = getReconnectCredentialIdentity({
        login_token: 'not.a.valid-jwt!!!',
      });
      const nonJwt2 = getReconnectCredentialIdentity({
        login_token: 'not.a.valid-jwt!!!',
      });
      const nonJwtOther = getReconnectCredentialIdentity({
        login_token: 'different-opaque-token',
      });
      expect(nonJwt1).not.toBeNull();
      expect(nonJwt1).toBe(nonJwt2);
      expect(nonJwt1).not.toBe(nonJwtOther);
    });

    it('derives identity from anonymous_login target_type and target_id', () => {
      const id1 = getReconnectCredentialIdentity({
        anonymous_login: {
          target_type: 'ai_assistant',
          target_id: 'asst_1',
          target_version_id: 'v1',
        },
      });
      const id2 = getReconnectCredentialIdentity({
        anonymous_login: {
          target_type: 'ai_assistant',
          target_id: 'asst_1',
          target_version_id: 'v2',
        },
      });
      const idOther = getReconnectCredentialIdentity({
        anonymous_login: {
          target_type: 'ai_assistant',
          target_id: 'asst_2',
        },
      });

      expect(id1).not.toBeNull();
      expect(id1).toBe(id2);
      expect(id1).not.toBe(idOther);
    });

    it('returns null for empty or missing options', () => {
      expect(getReconnectCredentialIdentity()).toBeNull();
      expect(getReconnectCredentialIdentity(null)).toBeNull();
      expect(getReconnectCredentialIdentity({})).toBeNull();
      expect(
        getReconnectCredentialIdentity({
          login: '',
          login_token: '',
          anonymous_login: { target_type: '', target_id: '' },
        })
      ).toBeNull();
    });
  });
});

describe('active-calls recovery marker storage', () => {
  afterEach(() => {
    clearActiveCallsRecoveryMarker();
  });

  it('returns null when nothing is stored', () => {
    const result = getActiveCallsRecoveryMarker();
    expect(result).toBeNull();
  });

  it('round-trips a set then a get', () => {
    const now = Date.now();
    // The producer (Verto/index.ts beforeunload handler) projects each active
    // call to the narrow `{ id, customHeaders }` shape — it pulls
    // `call.options.customHeaders`, NOT `options.telnyxSessionId`. The tests
    // mirror that real projection so they pin the actual persisted shape.
    setActiveCallsRecoveryMarker(
      [
        asStoredCall({
          id: 'call-a',
          customHeaders: [{ name: 'X-Test', value: 'a' }],
        }),
        asStoredCall({
          id: 'call-b',
          customHeaders: undefined,
        }),
      ],
      'sess-1',
      now
    );

    const result = getActiveCallsRecoveryMarker(now);
    // getActiveCallsRecoveryMarker clears storage after reading.
    expect(result).not.toBeNull();
    expect(result!.calls.length).toBe(2);
    expect(result!.sessionId).toBe('sess-1');

    const a = result!.calls.find((m) => m.id === 'call-a');
    expect(a).toBeDefined();
    // Only the narrow projection (id + customHeaders) is persisted; the
    // consume path (VertoHandler) reads only `id` and `customHeaders`.
    expect(a!.id).toBe('call-a');
    expect(a!.customHeaders).toEqual([{ name: 'X-Test', value: 'a' }]);

    const b = result!.calls.find((m) => m.id === 'call-b');
    expect(b).toBeDefined();
    expect(b!.customHeaders).toBeUndefined();
  });

  it('drops records older than RECOVERY_MARKER_MAX_AGE_MS and clears storage', () => {
    const baseTime = 1000000;
    setActiveCallsRecoveryMarker(
      [asStoredCall({ id: 'old-call', state: 'active', options: {} })],
      'sess-old',
      baseTime
    );

    // Just inside the deadline → returned.
    let result = getActiveCallsRecoveryMarker(
      baseTime + RECOVERY_MARKER_MAX_AGE_MS
    );
    expect(result).not.toBeNull();
    expect(result!.calls.length).toBe(1);

    // Re-set to test the just-past-deadline path (a fresh marker for this leg).
    setActiveCallsRecoveryMarker(
      [asStoredCall({ id: 'old-call', state: 'active', options: {} })],
      'sess-old',
      baseTime
    );

    // Just past the deadline → cleared and null.
    result = getActiveCallsRecoveryMarker(
      baseTime + RECOVERY_MARKER_MAX_AGE_MS + 1
    );
    expect(result).toBeNull();

    // Storage key should have been removed.
    expect(sessionStorage.getItem(ACTIVE_CALLS_KEY)).toBeNull();
  });

  it('clearActiveCallsRecoveryMarker removes the key', () => {
    setActiveCallsRecoveryMarker(
      [asStoredCall({ id: 'c', state: 'active', options: {} })],
      's'
    );
    // getActiveCallsRecoveryMarker is a peek (non-consuming) read, so test the
    // explicit clear directly.
    clearActiveCallsRecoveryMarker();

    const result = getActiveCallsRecoveryMarker();
    expect(result).toBeNull();
    expect(sessionStorage.getItem(ACTIVE_CALLS_KEY)).toBeNull();
  });

  it('returns null and clears storage when the payload is malformed JSON', () => {
    sessionStorage.setItem(ACTIVE_CALLS_KEY, 'not-json{');

    const result = getActiveCallsRecoveryMarker();
    expect(result).toBeNull();
    expect(sessionStorage.getItem(ACTIVE_CALLS_KEY)).toBeNull();
  });

  it('returns null and clears storage when the payload is not a container object', () => {
    sessionStorage.setItem(
      ACTIVE_CALLS_KEY,
      JSON.stringify({ id: 'x', state: 'active', options: {} })
    );

    const result = getActiveCallsRecoveryMarker();
    expect(result).toBeNull();
    expect(sessionStorage.getItem(ACTIVE_CALLS_KEY)).toBeNull();
  });

  it('returns null and clears storage when calls is not an array', () => {
    sessionStorage.setItem(
      ACTIVE_CALLS_KEY,
      JSON.stringify({
        sessionId: 's',
        calls: 'not-an-array',
        storedAt: Date.now(),
      })
    );

    const result = getActiveCallsRecoveryMarker();
    expect(result).toBeNull();
    expect(sessionStorage.getItem(ACTIVE_CALLS_KEY)).toBeNull();
  });

  it('does not throw when sessionStorage getItem throws', () => {
    const original = sessionStorage.getItem;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (sessionStorage as any).getItem = jest.fn(() => {
      throw new Error('blocked');
    });

    expect(() => getActiveCallsRecoveryMarker()).not.toThrow();
    const result = getActiveCallsRecoveryMarker();
    expect(result).toBeNull();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (sessionStorage as any).getItem = original;
  });

  it('does not throw when sessionStorage setItem throws', () => {
    const original = sessionStorage.setItem;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (sessionStorage as any).setItem = jest.fn(() => {
      throw new Error('blocked');
    });

    expect(() =>
      setActiveCallsRecoveryMarker(
        [asStoredCall({ id: 'c', state: 'active', options: {} })],
        's'
      )
    ).not.toThrow();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (sessionStorage as any).setItem = original;
    // Clean up any partial state (write semantics vary by mock timing).
    clearActiveCallsRecoveryMarker();
  });

  it('keeps storage after a successful read (peek, non-consuming)', () => {
    const now = Date.now();
    setActiveCallsRecoveryMarker(
      [asStoredCall({ id: 'call-x', state: 'active', options: {} })],
      'sess-x',
      now
    );

    // First read returns the marker WITHOUT clearing storage (peek semantics
    // — multiple consumers in the same reconnect/page-load cycle can read it).
    const first = getActiveCallsRecoveryMarker(now);
    expect(first).not.toBeNull();
    expect(first!.calls.length).toBe(1);
    expect(first!.sessionId).toBe('sess-x');

    // Second read sees the same marker — storage was NOT cleared by the first.
    const second = getActiveCallsRecoveryMarker(now);
    expect(second).not.toBeNull();
    expect(second!.calls.length).toBe(1);
    expect(second!.sessionId).toBe('sess-x');

    // Explicit clear drains the marker.
    clearActiveCallsRecoveryMarker();
    expect(getActiveCallsRecoveryMarker(now)).toBeNull();
  });

  it('persists only the narrow projection and excludes sensitive host fields', () => {
    const now = Date.now();
    // The producer (Verto/index.ts) projects each active call to the narrow
    // shape before calling setActiveCallsRecoveryMarker. Simulate that here:
    // the persisted record carries only `id` + `customHeaders`, never the full
    // Call (which would include session/peer/localStream/remoteStream/iceServers/...).
    setActiveCallsRecoveryMarker(
      [
        asStoredCall({
          id: 'call-narrow',
          customHeaders: [{ name: 'X-Custom', value: 'narrow' }],
        }),
      ],
      'sess-narrow',
      now
    );

    const result = getActiveCallsRecoveryMarker(now);
    expect(result).not.toBeNull();
    expect(result!.calls.length).toBe(1);
    const serialized = JSON.stringify(result!.calls[0]);
    // The narrow projection never includes these sensitive / host fields.
    expect(serialized).not.toContain('"session"');
    expect(serialized).not.toContain('"peer"');
    expect(serialized).not.toContain('"localStream"');
    expect(serialized).not.toContain('"remoteStream"');
    expect(serialized).not.toContain('"iceServers"');
    // The persisted custom headers ARE present.
    expect(serialized).toContain('"customHeaders"');
    expect(serialized).toContain('"X-Custom"');
    // The legacy correlation-id fields are NOT part of the narrow projection
    // (the producer maps only `customHeaders`, not `options.telnyxSessionId`).
    expect(serialized).not.toContain('"telnyxSessionId"');
    expect(serialized).not.toContain('"telnyxCallControlId"');
  });

  it('returns the parsed payload verbatim (no per-record filtering) when the top-level shape is valid', () => {
    const now = Date.now();
    // Manually inject a payload with a mix of well-formed and malformed records.
    // getActiveCallsRecoveryMarker validates only the top-level shape
    // (`calls` is a non-empty array, fresh `storedAt`); it does NOT filter
    // individual records. Per the accepted PR direction ("return
    // IStoredActiveCalls object or null. No extra logic here"), the consumer
    // (VertoHandler) is responsible for tolerating malformed entries via its
    // per-record try/catch. This test pins that contract: the raw `calls`
    // array is returned as-is.
    sessionStorage.setItem(
      ACTIVE_CALLS_KEY,
      JSON.stringify({
        sessionId: 'sess-malformed',
        storedAt: now,
        calls: [
          { id: 'good-call', options: { telnyxSessionId: 'tsid-good' } },
          null,
          'not-an-object',
          { options: { telnyxSessionId: 'no-id' } },
          { id: '', options: {} },
        ],
      })
    );

    const result = getActiveCallsRecoveryMarker(now);
    expect(result).not.toBeNull();
    expect(result!.sessionId).toBe('sess-malformed');
    // The calls array is returned verbatim — no per-record filtering.
    expect(result!.calls.length).toBe(5);
    expect(result!.calls[0].id).toBe('good-call');
    expect(result!.calls[1]).toBeNull();
    expect(result!.calls[2]).toBe('not-an-object');
    // Storage is NOT cleared after a successful peek read — callers that
    // need at-most-once semantics must clear explicitly.
    expect(sessionStorage.getItem(ACTIVE_CALLS_KEY)).not.toBeNull();
    clearActiveCallsRecoveryMarker();
  });

  it('returns the parsed payload (not null) when all records are malformed but the top-level shape is valid', () => {
    const now = Date.now();
    // Top-level shape is valid: `calls` is a non-empty array and `storedAt`
    // is fresh. getActiveCallsRecoveryMarker does not inspect individual
    // records, so it returns the parsed object even when every record is
    // malformed. The `null` cases (malformed top-level, stale, empty array,
    // missing payload) are covered by the tests above.
    sessionStorage.setItem(
      ACTIVE_CALLS_KEY,
      JSON.stringify({
        sessionId: 'sess-all-bad',
        storedAt: now,
        calls: [null, { options: {} }, { id: 123 }],
      })
    );

    const result = getActiveCallsRecoveryMarker(now);
    expect(result).not.toBeNull();
    expect(result!.sessionId).toBe('sess-all-bad');
    expect(result!.calls.length).toBe(3);
    expect(result!.calls[0]).toBeNull();
    // Storage is NOT cleared after a successful peek read.
    expect(sessionStorage.getItem(ACTIVE_CALLS_KEY)).not.toBeNull();
    clearActiveCallsRecoveryMarker();
  });
});
