IClientOptions
IClientOptions

## Table of contents

### Properties

- [anonymous_login](#anonymous_login)
- [callRecordingEndpoint](#callrecordingendpoint)
- [callRecordingFlushIntervalMs](#callrecordingflushintervalms)
- [callRecordingMaxBufferBytes](#callrecordingmaxbufferbytes)
- [callRecordingSampleRate](#callrecordingsamplerate)
- [callRecordingTracks](#callrecordingtracks)
- [callReportFlushInterval](#callreportflushinterval)
- [callReportInterval](#callreportinterval)
- [debug](#debug)
- [debugOutput](#debugoutput)
- [earlySdpAnswer](#earlysdpanswer)
- [enableCallRecording](#enablecallrecording)
- [enableCallReports](#enablecallreports)
- [env](#env)
- [forceRelayCandidate](#forcerelaycandidate)
- [hangupOnBeforeUnload](#hanguponbeforeunload)
- [iceServers](#iceservers)
- [keepConnectionAliveOnSocketClose](#keepconnectionaliveonsocketclose)
- [login](#login)
- [login_token](#login_token)
- [maxReconnectAttempts](#maxreconnectattempts)
- [mediaPermissionsRecovery](#mediapermissionsrecovery)
- [mutedMicOnStart](#mutedmiconstart)
- [password](#password)
- [prefetchIceCandidates](#prefetchicecandidates)
- [pushWhenActive](#pushwhenactive)
- [region](#region)
- [ringbackFile](#ringbackfile)
- [ringtoneFile](#ringtonefile)
- [rtcIp](#rtcip)
- [rtcPort](#rtcport)
- [skipLastVoiceSdkId](#skiplastvoicesdkid)
- [skipTrailing](#skiptrailing)
- [telemetry](#telemetry)
- [trickleIce](#trickleice)
- [useCanaryRtcServer](#usecanaryrtcserver)

## Properties

### anonymous_login

• `Optional` **anonymous_login**: `Object`

anonymous_login login options

#### Type declaration

| Name                 | Type                                                                                              | Description                                                                                                                                                                                                                                                                                                                                                           |
| :------------------- | :------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `target_id`          | `string`                                                                                          | The target ID to use for the anonymous login. this is typically the ID of the AI assistant you want to connect to.                                                                                                                                                                                                                                                    |
| `target_params?`     | [`TargetParams`](https://developers.telnyx.com/development/webrtc/js-sdk/interfaces/targetparams) | Optional parameters to pass to the target. These are forwarded to voice-sdk-proxy and mapped to custom headers on the SIP INVITE. Use `target_params.conversation_id` only to join an existing Telnyx AI conversation; omit it to start a new conversation. **`See`** [TargetParams](https://developers.telnyx.com/development/webrtc/js-sdk/interfaces/targetparams) |
| `target_type`        | `string`                                                                                          | A string indicating the target type, for now only `ai_assistant` is supported.                                                                                                                                                                                                                                                                                        |
| `target_version_id?` | `string`                                                                                          | The target version ID to use for the anonymous login. This is optional and can be used to specify a particular version of the AI assistant.                                                                                                                                                                                                                           |

---

### callRecordingEndpoint

• `Optional` **callRecordingEndpoint**: `string`

Endpoint path (relative to the SDK connection host) where recording
payloads are POSTed. Defaults to `/call_recording`, which voice-sdk-proxy
forwards to voice-sdk-debug. Override only if pointing at a custom
recording endpoint.

**`Default`**

```ts
'/call_recording';
```

---

### callRecordingFlushIntervalMs

• `Optional` **callRecordingFlushIntervalMs**: `number`

Interval in milliseconds between intermediate call-recording flushes.
Every interval the recorder POSTs its buffered RTP packets to the
`/call_recording` endpoint and clears the buffer. A final flush at end of
call submits the tail. Set to a value small enough that one interval of
audio (at the configured sample rate) stays below
`callRecordingMaxBufferBytes`.

**`Default`**

```ts
240000 (4 minutes)
```

---

### callRecordingMaxBufferBytes

• `Optional` **callRecordingMaxBufferBytes**: `number`

Hard cap in bytes on the in-memory call-recording packet buffer. On
overflow the recorder drops the oldest packets and emits a
`RECORDING_BUFFER_OVERFLOW` warning (once per flush window) so memory
stays bounded regardless of call length.

**`Default`**

```ts
8000000 (8 MB)
```

---

### callRecordingSampleRate

• `Optional` **callRecordingSampleRate**: `number`

Sample rate (Hz) advertised in the recording envelope sent to
voice-sdk-debug. The captured Float32 PCM frames carry the track's
actual sample rate; this value is what the server uses to interpret the
payload. 48 kHz is the typical WebRTC audio track rate.

**`Default`**

```ts
48000;
```

---

### callRecordingTracks

• `Optional` **callRecordingTracks**: (`"local"` \| `"remote"`)[]

Which audio tracks to record. `local` is the outbound (microphone) track,
`remote` is the inbound (remote party) track. By default both are
recorded so a single `.pcap` captures both directions for full
audio-quality diagnosis.

**`Default`**

```ts
['local', 'remote'];
```

---

### callReportFlushInterval

• `Optional` **callReportFlushInterval**: `number`

Interval in milliseconds for submitting intermediate call reports while a call is active.
Set to 0 to disable time-based intermediate reports.

**`Default`**

```ts
180000 (3 minutes)
```

---

### callReportInterval

• `Optional` **callReportInterval**: `number`

Interval in milliseconds for collecting call statistics after the initial
high-resolution startup window. Stats are aggregated over each interval
and submitted as intermediate reports while the call is active.

**`Default`**

```ts
5000 (5 seconds)
```

---

### debug

• `Optional` **debug**: `boolean`

Enable debug mode for this client.

Prints the SDK's debug-level logs to the browser console and collects
WebRTC stats for every call. The stats are delivered through the
`telnyx.stats.frame` and `telnyx.stats.report` events.

---

### debugOutput

• `Optional` **debugOutput**: `"file"` \| `"console"`

Where debug output goes while `debug` is on.

- `'console'` (default): debug logs are written to the browser console.
- `'file'`: debug logs are written to the browser console, and when a
  call ends the browser also downloads that call's WebRTC stats as a
  JSON file.

---

### earlySdpAnswer

• `Optional` **earlySdpAnswer**: `boolean`

When `true`, requests early SDP answers during standard authenticated
login. This option does not apply to anonymous login.

**`Default`**

```ts
false;
```

---

### enableCallRecording

• `Optional` **enableCallRecording**: `boolean`

Enable client-side call recording of the raw audio payload (depacketized
PCM) flowing through the active WebRTC audio tracks. When enabled, the SDK
captures PCM via `MediaStreamTrackProcessor` (Chromium-only), synthesizes
RTP packets, buffers them with a bounded in-memory ring buffer, and
submits intermediate flushes every `callRecordingFlushIntervalMs` plus a
final flush at end of call. Recordings are stored as `.pcap` files by
voice-sdk-debug for Wireshark-based audio-quality diagnosis.

**Browser support:** Requires `MediaStreamTrackProcessor` (Chrome 94+,
Edge 94+). Firefox and Safari are NOT supported — on those browsers the
recorder logs a single `RECORDING_UNAVAILABLE` warning and no-ops for the
rest of the call; the call itself is never affected.

**Privacy / consent:** Recording audio on the client requires user
consent by law in most jurisdictions. The SDK does NOT request consent —
applications that enable recording are responsible for the consent flow.

**CPU cost:** Two `MediaStreamTrackProcessor` instances per call add
measurable CPU on lower-end devices. Recording is off by default; set
`enableCallRecording: true` to opt in for deployments that need
diagnostic recordings.

**`Default`**

```ts
false;
```

---

### enableCallReports

• `Optional` **enableCallReports**: `boolean`

Enable automatic call quality reporting to voice-sdk-proxy.
When enabled, WebRTC stats are collected periodically during calls
and posted to the voice-sdk-proxy /call_report endpoint when the call ends.
Reports also include the client's initial registration timing summary.

**`Default`**

```ts
true;
```

---

### env

• `Optional` **env**: `Environment`

Environment to use for the connection.
So far this property is only for internal purposes.

---

### forceRelayCandidate

• `Optional` **forceRelayCandidate**: `boolean`

Force the use of a relay ICE candidate.

---

### hangupOnBeforeUnload

• `Optional` **hangupOnBeforeUnload**: `boolean`

Controls whether the SDK attempts to send BYE for active calls during
browser page unload. Enabled by default to preserve graceful call cleanup,
but applications that handle page lifecycle themselves can disable it to
avoid best-effort unload BYE races.

**`Default`**

```ts
true;
```

---

### iceServers

• `Optional` **iceServers**: `RTCIceServer`[]

ICE Servers to use for all calls within the client connection. Overrides the default ones.

---

### keepConnectionAliveOnSocketClose

• `Optional` **keepConnectionAliveOnSocketClose**: `boolean`

By passing `keepConnectionAliveOnSocketClose` as `true`, the SDK will attempt to keep Peer connection alive
when the WebSocket connection is closed unexpectedly (e.g. network interruption, device sleep, etc).

---

### login

• `Optional` **login**: `string`

The `username` to authenticate with your SIP Connection.
`login` and `password` will take precedence over
`login_token` for authentication.

---

### login_token

• `Optional` **login_token**: `string`

The JSON Web Token (JWT) to authenticate with your SIP Connection.
This is the recommended authentication strategy. [See how to create one](https://developers.telnyx.com/docs/v2/webrtc/quickstart).

---

### maxReconnectAttempts

• `Optional` **maxReconnectAttempts**: `number`

Maximum number of automatic socket reconnection attempts after an unexpected
disconnect. When the limit is reached, no further automatic reconnects are
scheduled and a `telnyx.error` event with code `RECONNECTION_EXHAUSTED` (45003)
is emitted. A manual `connect()` call resets the counter and starts a fresh
retry sequence.

Set to `0` to allow unlimited automatic reconnect attempts.
When omitted, defaults to `10`.

**`Default`**

```ts
10;
```

---

### mediaPermissionsRecovery

• `Optional` **mediaPermissionsRecovery**: `Object`

Configuration for media permissions recovery on inbound calls.
When enabled and the initial `getUserMedia` call fails while answering,
the SDK emits a recoverable `telnyx.error` event with `resume()` and
`reject()` callbacks so the app can prompt the user to fix permissions
before the call fails.

Recovery is attempted only for inbound calls. If the app calls
`resume()`, the SDK retries `getUserMedia`. If the app calls `reject()`
or does not respond before `timeout`, recovery fails and the call is
terminated with the usual media error flow.

In the recovery flow the emitted error carries `event.recoverable === true`
(top-level) plus the `resume`/`reject`/`retryDeadline` helpers, and
`event.error.fatal === false` (the SDK is actively handling recovery via
the app's cooperation). Outside the recovery flow, media failures are
terminal (`event.error.fatal === true`, no top-level `recoverable`).

**`Example`**

```js
import { isMediaRecoveryErrorEvent } from '@telnyx/webrtc';

const client = new TelnyxRTC({
  login_token: '...',
  mediaPermissionsRecovery: {
    enabled: true,
    timeout: 20000,
    onSuccess: () => console.log('Media recovered'),
    onError: (err) => console.error('Recovery failed', err),
  },
});

client.on('telnyx.error', (event) => {
  if (isMediaRecoveryErrorEvent(event)) {
    // event.recoverable === true, event.error.fatal === false
    showPermissionDialog({
      onContinue: () => event.resume(),
      onCancel: () => event.reject?.(),
    });
  } else if (event.error.fatal) {
    // Terminal error — give up on this call/session
  }
});
```

#### Type declaration

| Name         | Type                         | Description                                                                                     |
| :----------- | :--------------------------- | :---------------------------------------------------------------------------------------------- |
| `enabled`    | `boolean`                    | Enable the recovery flow.                                                                       |
| `onError?`   | (`error`: `Error`) => `void` | Called when retry fails, the timeout expires, or the app calls `reject()`.                      |
| `onSuccess?` | () => `void`                 | Called when the retry `getUserMedia` succeeds after `resume()`.                                 |
| `timeout`    | `number`                     | Maximum time in ms to wait for the app to call `resume()` or `reject()`. Recommended max 25000. |

---

### mutedMicOnStart

• `Optional` **mutedMicOnStart**: `boolean`

Disabled microphone by default when the call starts or adding a new audio source.

---

### password

• `Optional` **password**: `string`

The `password` to authenticate with your SIP Connection.

---

### prefetchIceCandidates

• `Optional` **prefetchIceCandidates**: `boolean`

Enable or disable prefetching ICE candidates. Defaults to false.

Sets `iceCandidatePoolSize` to 1 when on and 0 when off. A deeper pool gains
nothing — BUNDLE negotiates the call down to a single transport, so only one
pre-gathered set is ever adopted — while costing one gathering pass per local
network interface per ICE server for each unit.

---

### pushWhenActive

• `Optional` **pushWhenActive**: `boolean`

When `true`, the backend sends mobile push notifications for incoming
calls even while this browser has an active registration for the same
credential, allowing browser and mobile clients to ring simultaneously.

**`Default`**

```ts
false;
```

---

### region

• `Optional` **region**: `string`

Region to use for the connection. Use [Region](https://developers.telnyx.com/development/webrtc/js-sdk/readme#region) for the supported
values, or omit this option to use automatic routing.

Pinning a region selects both the signaling host
(`<region>.rtc.telnyx.com`) and, unless `iceServers` is set, the TURN
servers used for media relay over UDP/TCP (`<region>.turn.telnyx.com`).
TURN over TLS on 443 keeps the flat `turn.telnyx.com` name.

Arbitrary strings remain supported for backwards compatibility.

---

### ringbackFile

• `Optional` **ringbackFile**: `string`

A URL to a wav/mp3 ringback file that will be used when you disable
"Generate Ringback Tone" in your SIP Connection.

---

### ringtoneFile

• `Optional` **ringtoneFile**: `string`

A URL to a wav/mp3 ringtone file.

---

### rtcIp

• `Optional` **rtcIp**: `string`

RTC connection IP address to use instead of the default one.
Useful when using a custom signaling server.

---

### rtcPort

• `Optional` **rtcPort**: `number`

RTC connection port to use instead of the default one.
Useful when using a custom signaling server.

---

### skipLastVoiceSdkId

• `Optional` **skipLastVoiceSdkId**: `boolean`

When reconnecting with a stored `voice_sdk_id`, append
`?skip_last_voice_sdk_id=true` to the WebSocket URL so VSP routes
the connection to a different b2bua-rtc instance instead of sticky-
reconnecting to the same one. Useful when retrying after errors
caused by stale state on a specific b2bua-rtc node.

**`Default`**

```ts
false;
```

---

### skipTrailing

• `Optional` **skipTrailing**: `boolean`

When set to `true`, appends `skip_trailing=true` to the VSP WebSocket
URL so VSP skips pre-routing identity resolution (telephony-tokens
validation and UsersClass trailing checks) for this connection.

This is intended for internal/test-infra usage (e.g. BBT-generated
credentials) where the connection should not participate in trailing
release routing. The actual login still goes to the upstream RTC
service for normal authentication — this only skips VSP's pre-routing
lookup used for trailing target selection.

**`Default`**

```ts
false;
```

---

### telemetry

• `Optional` **telemetry**: `ITelemetryOptions`

Call Report V2 telemetry (beta): one message per event. On by default: each
message goes to the telemetry socket only. `console: true` also prints it
after "[CR2 telemetry]"; `enabled: false` switches it off.

---

### trickleIce

• `Optional` **trickleIce**: `boolean`

Enable or disable Trickle ICE.

---

### useCanaryRtcServer

• `Optional` **useCanaryRtcServer**: `boolean`

Override VSP RTC routing for this connection. `true` forces the Canary
RTC server, `false` forces the stable RTC server, and omission leaves
routing to VSP's default load-based behavior.
