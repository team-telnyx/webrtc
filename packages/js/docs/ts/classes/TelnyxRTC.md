The `TelnyxRTC` client connects your application to the Telnyx backend,
enabling you to make outgoing calls and handle incoming calls.

**`Examples`**

```js
// Initialize the client
const client = new TelnyxRTC({
  // Use a JWT to authenticate (recommended)
  login_token: login_token,
  // or use your Connection credentials
  //  login: username,
  //  password: password,
});

// Attach event listeners
client
  .on('telnyx.ready', () => console.log('ready to call'))
  .on('telnyx.notification', (notification) => {
    console.log('notification:', notification);
  });

// Connect and login
client.connect();

// You can call client.disconnect() when you're done.
// Note: When you call `client.disconnect()` you need to remove all ON event methods you've had attached before.

// Disconnecting and Removing listeners.
client.disconnect();
client.off('telnyx.ready');
client.off('telnyx.notification');
```

## Hierarchy

- `default`

  ↳ **`TelnyxRTC`**

## Table of contents

### Constructors

- [constructor](#constructor)

### Properties

- [\_registrationTimings](#_registrationtimings)
- [callReportVoiceSdkId](#callreportvoicesdkid)
- [reconnectTokenCanaryRtcServer](#reconnecttokencanaryrtcserver)
- [reconnectTokenRegion](#reconnecttokenregion)
- [reconnectTokenVoiceSdkId](#reconnecttokenvoicesdkid)
- [telemetry](#telemetry)

### Accessors

- [connected](#connected)
- [iceServers](#iceservers)
- [localElement](#localelement)
- [localElementId](#localelementid)
- [mediaConstraints](#mediaconstraints)
- [reconnectDelay](#reconnectdelay)
- [remoteElement](#remoteelement)
- [remoteElementId](#remoteelementid)
- [speaker](#speaker)

### Methods

- [\_terminateActiveCallsLocally](#_terminateactivecallslocally)
- [checkPermissions](#checkpermissions)
- [clearReconnectToken](#clearreconnecttoken)
- [connect](#connect)
- [disableMicrophone](#disablemicrophone)
- [disconnect](#disconnect)
- [enableMicrophone](#enablemicrophone)
- [getActiveCalls](#getactivecalls)
- [getAudioInDevices](#getaudioindevices)
- [getAudioOutDevices](#getaudiooutdevices)
- [getDeviceResolutions](#getdeviceresolutions)
- [getDevices](#getdevices)
- [getVideoDevices](#getvideodevices)
- [handleLoginError](#handleloginerror)
- [hasActiveCall](#hasactivecall)
- [login](#login)
- [logout](#logout)
- [markSocketAlive](#marksocketalive)
- [newCall](#newcall)
- [off](#off)
- [on](#on)
- [onOutboundConfirmed](#onoutboundconfirmed)
- [onSignalingRequestTimeout](#onsignalingrequesttimeout)
- [reportIceRestartFailed](#reporticerestartfailed)
- [reportNoRtp](#reportnortp)
- [reportPeerFailure](#reportpeerfailure)
- [resetReconnectAttempts](#resetreconnectattempts)
- [runMicrophoneCheck](#runmicrophonecheck)
- [runNetworkCheck](#runnetworkcheck)
- [runPreCall](#runprecall)
- [serverDisconnect](#serverdisconnect)
- [setAudioSettings](#setaudiosettings)
- [setPingReceived](#setpingreceived)
- [startSignalingHealthMonitor](#startsignalinghealthmonitor)
- [stopSignalingHealthMonitor](#stopsignalinghealthmonitor)
- [triggerIceRestart](#triggericerestart)
- [keepConnectionWarm](#keepconnectionwarm)
- [prepareConnection](#prepareconnection)
- [webRTCInfo](#webrtcinfo)
- [webRTCSupportedBrowserList](#webrtcsupportedbrowserlist)

## Constructors

### constructor

• **new TelnyxRTC**(`options`)

Creates a new `TelnyxRTC` instance with the provided options.

#### Parameters

| Name      | Type                                                                                                  | Description                       |
| :-------- | :---------------------------------------------------------------------------------------------------- | :-------------------------------- |
| `options` | [`IClientOptions`](https://developers.telnyx.com/development/webrtc/js-sdk/interfaces/iclientoptions) | Options for initializing a client |

**`Examples`**

Authenticating with a JSON Web Token:

```javascript
const client = new TelnyxRTC({
  login_token: login_token,
});
```

Authenticating with username and password credentials:

```js
const client = new TelnyxRTC({
  login: username,
  password: password,
});
```

#### Custom ringtone and ringback

Custom ringback and ringtone files can be a wav/mp3 in your local public folder
or a file hosted on a CDN, ex: https://cdn.company.com/sounds/call.mp3.

To use the `ringbackFile`, make sure the "Generate Ringback Tone" option is **disabled**
in your [Telnyx Portal connection](https://portaldev.telnyx.com/#/app/connections)
configuration (Inbound tab.)

```js
const client = new TelnyxRTC({
  login_token: login_token,
  ringtoneFile: './sounds/incoming_call.mp3',
  ringbackFile: './sounds/ringback_tone.mp3',
});
```

#### To hear/view calls in the browser, you'll need to specify an HTML media element:

```js
client.remoteElement = 'remoteMedia';
```

The corresponding HTML:

```html
<audio id="remoteMedia" autoplay="true" />
<!-- or for video: -->
<!-- <video id="remoteMedia" autoplay="true" playsinline="true" /> -->
```

#### Overrides

TelnyxRTCClient.constructor

## Properties

### \_registrationTimings

• `Optional` **\_registrationTimings**: `default`

Bounded diagnostics for the initial registration flow.

#### Inherited from

TelnyxRTCClient.\_registrationTimings

---

### callReportVoiceSdkId

• **callReportVoiceSdkId**: `string` = `null`

voice_sdk_id used when posting call report payloads for this session.

#### Inherited from

TelnyxRTCClient.callReportVoiceSdkId

---

### reconnectTokenCanaryRtcServer

• **reconnectTokenCanaryRtcServer**: `boolean`

Canary routing override associated with the persisted voice_sdk_id.

#### Inherited from

TelnyxRTCClient.reconnectTokenCanaryRtcServer

---

### reconnectTokenRegion

• **reconnectTokenRegion**: `string`

The pinned `region` the persisted voice_sdk_id was issued under (`null`: unpinned).

#### Inherited from

TelnyxRTCClient.reconnectTokenRegion

---

### reconnectTokenVoiceSdkId

• **reconnectTokenVoiceSdkId**: `string`

Persisted voice_sdk_id whose routing association is owned by this session.

#### Inherited from

TelnyxRTCClient.reconnectTokenVoiceSdkId

---

### telemetry

• **telemetry**: `ITelemetryCapture` = `null`

Call Report V2 telemetry (capture mode frames); null when off.

#### Inherited from

TelnyxRTCClient.telemetry

## Accessors

### connected

• `get` **connected**(): `boolean`

`true` if the client is connected to the Telnyx RTC server

#### Returns

`boolean`

**`Example`**

```js
const client = new TelnyxRTC(options);
console.log(client.connected); // => false
```

#### Inherited from

TelnyxRTCClient.connected

---

### iceServers

• `set` **iceServers**(`servers`): `void`

ICE servers used for every call unless `newCall()` overrides them.
Explicit `iceServers` are taken as given. Otherwise the SDK defaults for
the environment are used, with the plain TURN entries pointed at the
pinned `region`'s TURN name (`<region>.turn.telnyx.com`) when one is set,
so media relay stays in the same region as signaling. TURNS/443 keeps the
flat name.

#### Parameters

| Name      | Type             |
| :-------- | :--------------- |
| `servers` | `RTCIceServer`[] |

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.iceServers

---

### localElement

• `get` **localElement**(): `string` \| `Function` \| `HTMLMediaElement`

Gets the local html element.

#### Returns

`string` \| `Function` \| `HTMLMediaElement`

**`Example`**

```js
const client = new TelnyxRTC(options);

console.log(client.localElement);
// => HTMLMediaElement
```

#### Inherited from

TelnyxRTCClient.localElement

• `set` **localElement**(`tag`): `void`

Sets the local html element that will receive the local stream.

#### Parameters

| Name  | Type                                         |
| :---- | :------------------------------------------- |
| `tag` | `string` \| `Function` \| `HTMLMediaElement` |

#### Returns

`void`

**`Example`**

```js
const client = new TelnyxRTC(options);
client.localElement = 'localElementMediaId';
```

#### Inherited from

TelnyxRTCClient.localElement

---

### localElementId

• `get` **localElementId**(): `string`

The original string id supplied via the session-level `localElement`
setter (e.g. `client.localElement = 'localMediaId'`), or `null` when the
caller supplied a DOM element, a Function resolver, or nothing. Exposed
so the active-calls recovery marker can persist the session-level
element id for calls that rely on the session-level default (VSDK-408).

#### Returns

`string`

#### Inherited from

TelnyxRTCClient.localElementId

---

### mediaConstraints

• `get` **mediaConstraints**(): `Object`

Audio and video constraints currently used by the client.

#### Returns

`Object`

| Name    | Type                                 |
| :------ | :----------------------------------- |
| `audio` | `boolean` \| `MediaTrackConstraints` |
| `video` | `boolean` \| `MediaTrackConstraints` |

**`Examples`**

```js
const client = new TelnyxRTC(options);

console.log(client.mediaConstraints);
// => { audio: true, video: false }
```

#### Inherited from

TelnyxRTCClient.mediaConstraints

---

### reconnectDelay

• `get` **reconnectDelay**(): `number`

Reconnect delay with exponential backoff and jitter.

Uses the current `_reconnectAttempts` counter to compute the delay:

- Attempt 1: base 1s + jitter
- Attempt 2: ~2s + jitter
- Attempt 3: ~4s + jitter
- ... capped at 30s

The backoff is reset only on confirmed healthy registration (REGED),
not merely on socket open.

#### Returns

`number`

#### Inherited from

TelnyxRTCClient.reconnectDelay

---

### remoteElement

• `get` **remoteElement**(): `string` \| `Function` \| `HTMLMediaElement`

Gets the remote html element.

#### Returns

`string` \| `Function` \| `HTMLMediaElement`

**`Example`**

```js
const client = new TelnyxRTC(options);

console.log(client.remoteElement);
// => HTMLMediaElement
```

#### Inherited from

TelnyxRTCClient.remoteElement

• `set` **remoteElement**(`tag`): `void`

Sets the remote html element that will receive the remote stream.

This is the session-level default: any call that does not specify its own
`remoteElement` falls back to this element. Note that the session-level
element is shared across calls (last-writer-wins), so for concurrent calls
in one client session you should assign a distinct `remoteElement` per call
via `client.newCall({ remoteElement })` (outbound) or
`call.answer({ remoteElement })` (inbound). See the README "Per-call
remoteElement" section.

#### Parameters

| Name  | Type                                         |
| :---- | :------------------------------------------- |
| `tag` | `string` \| `Function` \| `HTMLMediaElement` |

#### Returns

`void`

**`Example`**

```js
const client = new TelnyxRTC(options);
client.remoteElement = 'remoteElementMediaId';
```

#### Inherited from

TelnyxRTCClient.remoteElement

---

### remoteElementId

• `get` **remoteElementId**(): `string`

The original string id supplied via the session-level `remoteElement`
setter (e.g. `client.remoteElement = 'remoteMediaId'`), or `null` when
the caller supplied a DOM element, a Function resolver, or nothing.
Mirrors [localElementId](#localelementid): exposed for the recovery marker so a
call relying on the session-level default can be restored by id after a
page reload (VSDK-408).

#### Returns

`string`

#### Inherited from

TelnyxRTCClient.remoteElementId

---

### speaker

• `get` **speaker**(): `string`

Default audio output device, if set by client.

#### Returns

`string`

**`Example`**

```js
const client = new TelnyxRTC(options);

console.log(client.speaker);
// => "abc123xyz"
```

#### Inherited from

TelnyxRTCClient.speaker

• `set` **speaker**(`deviceId`): `void`

Sets the default audio output device for subsequent calls.

#### Parameters

| Name       | Type     |
| :--------- | :------- |
| `deviceId` | `string` |

#### Returns

`void`

**`Example`**

```js
let result = await client.getAudioOutDevices();

if (result.length) {
  client.speaker = result[1].deviceId;
}
```

#### Inherited from

TelnyxRTCClient.speaker

## Methods

### \_terminateActiveCallsLocally

▸ **\_terminateActiveCallsLocally**(`initiator`): `void`

Tear down every active call LOCALLY without sending BYE on the wire.

Used before emitting `RECONNECTION_EXHAUSTED` (and any other path where
the signaling socket is already dead). Sending BYE over a dead socket
would only generate `BYE_SEND_FAILED` noise, so each call is finalized
via `hangup({ initiator }, false)` — which closes the RTCPeerConnection,
stops media, fires the local hangup notification, and removes the call
from `session.calls`, but skips the outbound BYE. (VSDK-318 Step 4.d)

#### Parameters

| Name        | Type     | Description                                                                                                                |
| :---------- | :------- | :------------------------------------------------------------------------------------------------------------------------- |
| `initiator` | `string` | Hangup initiator logged by `hangup()`, naming the code path that gave up on the calls (e.g. `sdk:reconnection-exhausted`). |

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.\_terminateActiveCallsLocally

---

### checkPermissions

▸ **checkPermissions**(`audio?`, `video?`): `Promise`\<`boolean`\>

Checks if the browser has the permission to access mic and/or webcam

#### Parameters

| Name    | Type      | Default value | Description                                  |
| :------ | :-------- | :------------ | :------------------------------------------- |
| `audio` | `boolean` | `true`        | Whether to check for microphone permissions. |
| `video` | `boolean` | `true`        | Whether to check for webcam permissions.     |

#### Returns

`Promise`\<`boolean`\>

**`Examples`**

Checking for audio and video permissions:

```js
const client = new TelnyxRTC(options);

client.checkPermissions();
```

Checking only for audio permissions:

```js
const client = new TelnyxRTC(options);

client.checkPermissions(true, false);
```

Checking only for video permissions:

```js
const client = new TelnyxRTC(options);

client.checkPermissions(false, true);
```

#### Inherited from

TelnyxRTCClient.checkPermissions

---

### clearReconnectToken

▸ **clearReconnectToken**(): `void`

Clears the reconnect token from sessionStorage.
This forces the next connection to pick a new b2bua-rtc instance
via weighted round-robin instead of sticking to the same one.

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.clearReconnectToken

---

### connect

▸ **connect**(): `Promise`\<`void`\>

Creates a new connection for exchanging data with the WebRTC server

#### Returns

`Promise`\<`void`\>

**`Examples`**

```js
const client = new TelnyxRTC(options);

client.connect();
```

#### Inherited from

TelnyxRTCClient.connect

---

### disableMicrophone

▸ **disableMicrophone**(): `void`

Disables use of the microphone in subsequent calls.

Note: This setting will be ignored if `audio: true` is
specified when creating a new call.

#### Returns

`void`

**`Examples`**

```js
const client = new TelnyxRTC(options);

client.disableMicrophone();
```

Keep in mind that new calls will fail if both the
microphone and webcam is disabled. Make sure that the
webcam is manually enabled, or `video: true` is
specified before disabling the microphone.

```js
const client = new TelnyxRTC({
  ...options,
  video: true,
});

client.disableMicrophone();
```

#### Inherited from

TelnyxRTCClient.disableMicrophone

---

### disconnect

▸ **disconnect**(): `Promise`\<`void`\>

Disconnect all active calls

#### Returns

`Promise`\<`void`\>

**`Examples`**

```js
const client = new TelnyxRTC(options);

client.disconnect();
```

#### Inherited from

TelnyxRTCClient.disconnect

---

### enableMicrophone

▸ **enableMicrophone**(): `void`

Enables use of the microphone in subsequent calls.

Note: This setting will be ignored if `audio: false` is
specified when creating a new call.

#### Returns

`void`

**`Examples`**

```js
const client = new TelnyxRTC(options);

client.enableMicrophone();
```

#### Inherited from

TelnyxRTCClient.enableMicrophone

---

### getActiveCalls

▸ **getActiveCalls**(): `IWebRTCCall`[]

Returns an array of calls currently in a non-terminal state.
Used by the multi-call detector to decide whether to emit a
`MULTIPLE_ACTIVE_CALLS_DETECTED` warning.

#### Returns

`IWebRTCCall`[]

#### Inherited from

TelnyxRTCClient.getActiveCalls

---

### getAudioInDevices

▸ **getAudioInDevices**(): `Promise`\<`MediaDeviceInfo`[]\>

Returns the audio input devices supported by the browser.

#### Returns

`Promise`\<`MediaDeviceInfo`[]\>

Promise with an array of MediaDeviceInfo

**`Examples`**

Using async/await:

```js
async function() {
  const client = new TelnyxRTC(options);

  let result = await client.getAudioInDevices();

  console.log(result);
}
```

Using ES6 `Promises`:

```js
client.getAudioInDevices().then((result) => {
  console.log(result);
});
```

#### Inherited from

TelnyxRTCClient.getAudioInDevices

---

### getAudioOutDevices

▸ **getAudioOutDevices**(): `Promise`\<`MediaDeviceInfo`[]\>

Returns the audio output devices supported by the browser.

Browser Compatibility Note: Firefox has yet to fully implement
audio output devices. As of v63, this feature is behind the
user preference `media.setsinkid.enabled`.
See: https://bugzilla.mozilla.org/show_bug.cgi?id=1152401#c98

#### Returns

`Promise`\<`MediaDeviceInfo`[]\>

Promise with an array of MediaDeviceInfo

**`Examples`**

Using async/await:

```js
async function() {
  const client = new TelnyxRTC(options);

  let result = await client.getAudioOutDevices();

  console.log(result);
}
```

Using ES6 `Promises`:

```js
client.getAudioOutDevices().then((result) => {
  console.log(result);
});
```

#### Inherited from

TelnyxRTCClient.getAudioOutDevices

---

### getDeviceResolutions

▸ **getDeviceResolutions**(`deviceId`): `Promise`\<`any`[]\>

Returns supported resolution for the given webcam.

#### Parameters

| Name       | Type     | Description                      |
| :--------- | :------- | :------------------------------- |
| `deviceId` | `string` | the `deviceId` from your webcam. |

#### Returns

`Promise`\<`any`[]\>

**`Examples`**

If `deviceId` is `null`

1. if `deviceId` is `null` and you don't have a webcam connected to your computer,
   it will throw an error with the message `"Requested device not found"`.

2. if `deviceId` is `null` and you have one or more webcam connected to your computer,
   it will return a list of resolutions from the default device set up in your operating system.

Using async/await:

```js
async function() {
  const client = new TelnyxRTC(options);
  let result = await client.getDeviceResolutions();
  console.log(result);
}
```

Using ES6 `Promises`:

```js
client.getDeviceResolutions().then((result) => {
  console.log(result);
});
```

If `deviceId` is **not** `null`

it will return a list of resolutions from the `deviceId` sent.

Using async/await:

```js
async function() {
  const client = new TelnyxRTC(options);
  let result = await client.getDeviceResolutions(deviceId);
  console.log(result);
}
```

Using ES6 `Promises`:

```js
client.getDeviceResolutions(deviceId).then((result) => {
  console.log(result);
});
```

**`Deprecated`**

#### Inherited from

TelnyxRTCClient.getDeviceResolutions

---

### getDevices

▸ **getDevices**(): `Promise`\<`MediaDeviceInfo`[]\>

Returns a list of devices supported by the browser

#### Returns

`Promise`\<`MediaDeviceInfo`[]\>

**`Examples`**

Using async/await:

```js
async function() {
  const client = new TelnyxRTC(options);
  let result = await client.getDevices();
  console.log(result);
}
```

Using ES6 `Promises`:

```js
client.getDevices().then((result) => {
  console.log(result);
});
```

#### Inherited from

TelnyxRTCClient.getDevices

---

### getVideoDevices

▸ **getVideoDevices**(): `Promise`\<`MediaDeviceInfo`[]\>

Returns a list of video devices supported by the browser (i.e. webcam).

#### Returns

`Promise`\<`MediaDeviceInfo`[]\>

Promise with an array of MediaDeviceInfo

**`Examples`**

Using async/await:

```js
async function() {
  const client = new TelnyxRTC(options);
  let result = await client.getVideoDevices();
  console.log(result);
}
```

Using ES6 `Promises`:

```js
client.getVideoDevices().then((result) => {
  console.log(result);
});
```

**`Deprecated`**

#### Inherited from

TelnyxRTCClient.getVideoDevices

---

### handleLoginError

▸ **handleLoginError**(`error`): `void`

Handle login error

#### Parameters

| Name    | Type  |
| :------ | :---- |
| `error` | `any` |

#### Returns

`void`

void

#### Inherited from

TelnyxRTCClient.handleLoginError

---

### hasActiveCall

▸ **hasActiveCall**(): `boolean`

Returns true if there is at least one active (non-terminated) call.
Public so that BaseCall can check if the monitor should stop.

#### Returns

`boolean`

#### Inherited from

TelnyxRTCClient.hasActiveCall

---

### login

▸ **login**(`options?`): `Promise`\<`void`\>

Re-authenticate with the Telnyx RTC server using existing or new credentials within an active WebSocket connection.

This method allows updating session authentication credentials (login/password, JWT token, or anonymous login)
and immediately re-authenticates without requiring a full socket reconnection. This is particularly useful for:

- Refreshing expired JWT tokens during an active session
- Switching to different user credentials
- Re-authenticating after token expiration errors

#### Parameters

| Name                 | Type                       | Description                                                                    |
| :------------------- | :------------------------- | :----------------------------------------------------------------------------- |
| `options`            | `Object`                   | Configuration object for the login operation                                   |
| `options.creds?`     | `ILoginParams`             | Optional credential parameters to update before authentication                 |
| `options.onError?`   | (`error`: `any`) => `void` | Callback function invoked when authentication fails, receives the error object |
| `options.onSuccess?` | () => `void`               | Callback function invoked when authentication succeeds                         |

#### Returns

`Promise`\<`void`\>

Promise<void>

**`Example`**

**Re-authenticate with existing credentials:**

```js
// Uses the credentials already stored in session options
await client.login();
```

**`Example`**

**Refresh an expired JWT token:**

```js
const newToken = await fetchNewJwtToken();
await client.login({
  creds: { login_token: newToken },
});
```

**`Example`**

**Update login credentials with callbacks:**

```js
await client.login({
  creds: {
    login: 'newuser@example.com',
    password: 'newpassword',
  },
  onSuccess: () => {
    console.log('Successfully re-authenticated!');
  },
  onError: (error) => {
    console.error('Authentication failed:', error);
  },
});
```

**`Example`**

**Switch to anonymous login:**

```js
await client.login({
  creds: {
    anonymous_login: {
      target_type: 'ai_assistant',
      target_id: 'asst_12345',
      target_version_id: 'v1',
    },
  },
});
```

#### Inherited from

TelnyxRTCClient.login

---

### logout

▸ **logout**(): `void`

Alias for .disconnect()

#### Returns

`void`

**`Deprecated`**

#### Inherited from

TelnyxRTCClient.logout

---

### markSocketAlive

▸ **markSocketAlive**(): `void`

Any inbound message proves the socket is alive: same keepalive effect as
setPingReceived(), without the "Ping received" line (V1 printed it after
every server request).

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.markSocketAlive

---

### newCall

▸ **newCall**(`options`): [`Call`](https://developers.telnyx.com/development/webrtc/js-sdk/classes/call)

Makes a new outbound call.

#### Parameters

| Name      | Type                                                                                              | Description                    |
| :-------- | :------------------------------------------------------------------------------------------------ | :----------------------------- |
| `options` | [`ICallOptions`](https://developers.telnyx.com/development/webrtc/js-sdk/interfaces/icalloptions) | Options object for a new call. |

#### Returns

[`Call`](https://developers.telnyx.com/development/webrtc/js-sdk/classes/call)

The new outbound `Call` object.

**`Examples`**

Making an outbound call to `+1 856-444-0362` using default values from the client:

```js
const call = client.newCall({
  destinationNumber: '+18564440362',
  callerNumber: '+15551231234',
});
```

You can omit `callerNumber` when dialing a SIP address:

```js
const call = client.newCall({
  destinationNumber: 'sip:example-sip-username@voip-provider.example.net',
});
```

If you are making calls from one Telnyx connection to another, you may specify just the SIP username:

```js
const call = client.newCall({
  destinationNumber: 'telnyx-sip-username', // This is equivalent to 'sip:telnyx-sip-username@sip.telnyx.com'
});
```

### Error handling

An error will be thrown if `destinationNumber` is not specified.

```js
const call = client.newCall().catch(console.error);
// => `destinationNumber is required`
```

### Setting Custom Headers

```js
client.newCall({
  destinationNumber: '18004377950',

  callerNumber: '155531234567',

  customHeaders: [{ name: 'X-Header', value: 'value' }],
});
```

### Emergency Calls (911 / 933)

An emergency call is an ordinary outbound call to an emergency number. Nothing in the client
treats it specially: the platform classifies the destination, routes it to the emergency carrier
and locates the caller. Two things on the call matter:

- `callerNumber` identifies the caller. The platform uses it to find the emergency address
  registered on that number and gives it to the emergency service as the callback number, so it
  must be a number on your account with emergency services enabled, in `+E.164` form. A Caller ID
  Override on the connection can replace it: an override that applies to emergency calls
  (`always`, `emergency`) does so unconditionally, and a `normal` override is used as the fallback
  when `callerNumber` is not a valid number. Leave the override off on connections that place
  emergency calls.
- `customHeaders` can carry the caller's coordinates as `X-Latitude` / `X-Longitude`, for callers
  whose location differs from the address registered on the number. This is Telnyx's built-in
  geolocation for emergency calls, available for U.S. destinations, and it has to be enabled by
  Telnyx support (PIDF-LO) on the number used as `callerNumber` before the coordinates are used to
  route the call. Forwarding the headers alone does not locate the caller; validate with a `933`
  test and listen for the location readback.

Never test with `911`. Dial `933`: it takes the same path and reads the location back without
dispatching anyone. Emergency calls from a number without emergency services enabled are treated
as unregistered and charged a penalty.

```js
navigator.geolocation.getCurrentPosition(({ coords }) => {
  client.newCall({
    destinationNumber: '933',
    callerNumber: '+13125550100',
    customHeaders: [
      { name: 'X-Latitude', value: coords.latitude.toFixed(6) },
      { name: 'X-Longitude', value: coords.longitude.toFixed(6) },
    ],
  });
});
```

The emergency service calls back `callerNumber`, as an ordinary inbound call to that number —
not to the browser session. Route it to something always answered. Keep `call.id` and
`call.telnyxIDs` from the call: they match the `webrtc` detail record (`call_id`, `telnyx_leg_id`)
and let Telnyx support confirm what reached the emergency carrier. The account notification
"Emergency Number Dialed" can alert you per number.

### Setting Preferred Codec

You can pass `preferred_codecs` to the `newCall` method to set codec preference during the call.

`preferred_codecs` is a sub-array of the codecs returned by [RTCRtpReceiver.getCapabilities('audio')](https://developer.mozilla.org/en-US/docs/Web/API/RTCRtpReceiver/getCapabilities_static#codecs)

```js
const allCodecs = RTCRtpReceiver.getCapabilities('audio').codecs;

const PCMACodec = allCodecs.find((c) =>
  c.mimeType.toLowerCase().includes('pcma')
);

client.newCall({
  destinationNumber: 'xxx',
  preferred_codecs: [PCMACodec],
});
```

### Linking a call to an existing call

Pass `linkTo` with the `call_control_id` of a call that is already in progress on Telnyx (for example the customer leg of a contact-center call). The SDK sends it as `link_to` on the invite so Telnyx can place the new call on the same media instance as the linked call. Nothing is sent when `linkTo` is not set.

```js
client.newCall({
  destinationNumber: 'sip:agent-queue@sip.telnyx.com',
  linkTo: 'v3:7Jg2kd8bK9u2Q0qWw1yGgQgQ8p0M3wZtVt3dX5cZ9n9mYy6w8f6rQg',
});
```

### Warming up the connection

`TelnyxRTC.prepareConnection()` is a static method: call it as soon as the page loads, before
a client exists, when the user may place a call later. One `HEAD` request to the signaling host
resolves its name, opens TCP and completes the TLS handshake, so `connect()` starts with the
address in the browser's DNS cache and the certificate already validated. Pass the same `env`,
`region` or `host` you will construct the client with; the defaults target the production
anycast host. It never throws: the promise resolves `true` when the handshake completed and
`false` otherwise. Browsers keep a resolved address for about a minute, so one call only
helps a `connect()` that follows within that window.

```js
// right before connecting
await TelnyxRTC.prepareConnection({ region: Region.EU });
const client = new TelnyxRTC({ login_token, region: Region.EU });
client.connect();
```

When the connect may come much later, for example an agent console that is open all day,
`TelnyxRTC.keepConnectionWarm()` repeats the warm-up every 50 s (under the browser's DNS
cache) until the function it returns is called:

```js
// at page load
const stopWarming = TelnyxRTC.keepConnectionWarm({ region: Region.EU });

// later, when the user wants to call
const client = new TelnyxRTC({ login_token, region: Region.EU });
client.connect();
stopWarming();
```

### ICE Candidate Prefetching

ICE candidate prefetching is disabled by default. To opt in, pass
`prefetchIceCandidates: true` to `newCall`. This pre-gathers one ICE candidate set when the
`RTCPeerConnection` is created, before `setLocalDescription` is called.

```js
client.newCall({
  destinationNumber: 'xxx',
  prefetchIceCandidates: true,
});
```

### Trickle ICE

Trickle ICE can be enabled by passing `trickleIce` to the `newCall` method.
example:

```js
client.newCall({
  destinationNumber: 'xxx',
  trickleIce: true,
});
```

### Call Recovery and `recoveredCallId`

When a call is recovered after a network reconnection (reattach), the SDK
creates a new call object and sets `recoveredCallId` to the ID of the ended call.
Use this to correlate the new call with the old one and avoid duplicate UI elements:

```js
client.on('telnyx.notification', (notification) => {
  if (notification.type === 'callUpdate') {
    const call = notification.call;
    if (call.recoveredCallId) {
      // This call replaced a previous call after recovery.
      // Remove the old dialer/UI for call.recoveredCallId
      removeDialer(call.recoveredCallId);
    }
  }
});
```

### Voice Isolation

Voice isolation options can be set by passing an `audio` object to the `newCall` method. This property controls the settings of a MediaStreamTrack object. For reference on available audio constraints, see [MediaTrackConstraints](https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints).
example:

```js
client.newCall({
  destinationNumber: 'xxx',
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
});
```

#### Overrides

TelnyxRTCClient.newCall

---

### off

▸ **off**(`eventName`, `callback?`): [`TelnyxRTC`](https://developers.telnyx.com/development/webrtc/js-sdk/classes/telnyxrtc)

Removes an event handler that were attached with .on().
If no handler parameter is passed, all listeners for that event will be removed.

#### Parameters

| Name        | Type                                     | Description                     |
| :---------- | :--------------------------------------- | :------------------------------ |
| `eventName` | `Error` \| `"telnyx.error"`              | Event name.                     |
| `callback?` | (`event`: `ITelnyxErrorEvent`) => `void` | Function handler to be removed. |

#### Returns

[`TelnyxRTC`](https://developers.telnyx.com/development/webrtc/js-sdk/classes/telnyxrtc)

The client object itself.

Note: a handler will be removed from the stack by reference
so make sure to use the same reference in both `.on()` and `.off()` methods.

**`Examples`**

Subscribe to the `telnyx.error` and then, remove the event handler.

```js
const errorHandler = (error) => {
  // Log the error..
};

const client = new TelnyxRTC(options);

client.on('telnyx.error', errorHandler);

// .. later
client.off('telnyx.error', errorHandler);
```

#### Inherited from

TelnyxRTCClient.off

---

### on

▸ **on**(`eventName`, `callback`): [`TelnyxRTC`](https://developers.telnyx.com/development/webrtc/js-sdk/classes/telnyxrtc)

Attaches an event handler for a specific type of event.

### Events

|                         |                                                      |
| ----------------------- | ---------------------------------------------------- |
| `telnyx.ready`          | The client is authenticated and available to use     |
| `telnyx.error`          | An error occurred at the session level               |
| `telnyx.notification`   | An update to the call or session                     |
| `telnyx.socket.open`    | The WebSocket connection has been made               |
| `telnyx.socket.close`   | The WebSocket connection is set to close             |
| `telnyx.socket.error`   | An error occurred at the WebSocket level             |
| `telnyx.socket.message` | The client has received a message through WebSockets |

#### Parameters

| Name        | Type                                     | Description                            |
| :---------- | :--------------------------------------- | :------------------------------------- |
| `eventName` | `Error` \| `"telnyx.error"`              | Event name.                            |
| `callback`  | (`event`: `ITelnyxErrorEvent`) => `void` | Function to call when the event comes. |

#### Returns

[`TelnyxRTC`](https://developers.telnyx.com/development/webrtc/js-sdk/classes/telnyxrtc)

The client object itself.

**`Examples`**

Subscribe to the `telnyx.ready` and `telnyx.error` events.

```js
const client = new TelnyxRTC(options);

client
  .on('telnyx.ready', (client) => {
    // Your client is ready!
  })
  .on('telnyx.error', (error) => {
    // Got an error...
  });
```

#### Inherited from

TelnyxRTCClient.on

---

### onOutboundConfirmed

▸ **onOutboundConfirmed**(): `void`

Called by Connection.send() when a request we sent comes back
answered. Feeds the monitor's outbound-liveness clock, which is what
distinguishes a working socket from one that only still receives.

Public because Connection calls it; not part of the app-facing API.

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.onOutboundConfirmed

---

### onSignalingRequestTimeout

▸ **onSignalingRequestTimeout**(`requestId`, `timeoutMs`, `method?`): `void`

Called when a signaling request times out (via Connection.RequestTimeoutError).
Delegates to the signaling health monitor for recovery.
Only critical methods (Modify, Bye, Ping) trigger force-reconnect;
non-critical timeouts are just logged.

#### Parameters

| Name        | Type     | Default value |
| :---------- | :------- | :------------ |
| `requestId` | `string` | `undefined`   |
| `timeoutMs` | `number` | `undefined`   |
| `method`    | `string` | `''`          |

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.onSignalingRequestTimeout

---

### reportIceRestartFailed

▸ **reportIceRestartFailed**(`callId`): `void`

Report that an ICE restart attempt failed for the given call.
Called by BaseCall when the ICE restart Modify request could not be
sent or the server returned an error.

The health monitor owns the recovery decision (whether to reconnect
the socket, when, etc.). BaseCall does NOT trigger recovery itself —
this handoff keeps recovery logic in one place.

#### Parameters

| Name     | Type     |
| :------- | :------- |
| `callId` | `string` |

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.reportIceRestartFailed

---

### reportNoRtp

▸ **reportNoRtp**(`callId`, `direction`): `void`

Report no-RTP condition to the health monitor.
Called by CallReportCollector when RTP bytes stop flowing
while media should be active.

The health monitor decides whether to trigger ICE restart
(if signaling is healthy) or socket reconnect (if signaling
is also unhealthy).

#### Parameters

| Name        | Type                        |
| :---------- | :-------------------------- |
| `callId`    | `string`                    |
| `direction` | `"inbound"` \| `"outbound"` |

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.reportNoRtp

---

### reportPeerFailure

▸ **reportPeerFailure**(`callId`, `evidence`): `void`

Report a peer/ICE failure to the health monitor.
Called by Peer when iceConnectionState or connectionState
transitions to 'failed'.

The health monitor decides whether to trigger ICE restart
(if signaling is healthy) or socket reconnect (if signaling
is also unhealthy).

#### Parameters

| Name       | Type                  |
| :--------- | :-------------------- |
| `callId`   | `string`              |
| `evidence` | `PeerFailureEvidence` |

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.reportPeerFailure

---

### resetReconnectAttempts

▸ **resetReconnectAttempts**(): `void`

Reset the automatic reconnection attempt counter.
Call this when the connection is fully established (e.g. on REGED)
or when the user manually initiates a reconnect after exhaustion.

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.resetReconnectAttempts

---

### runMicrophoneCheck

▸ **runMicrophoneCheck**(`options?`): `Promise`\<`PreCallDiagnosticReport`\>

Runs a microphone check using the `PreCallDiagnostic` framework.

This method performs an active microphone check: it calls
`getUserMedia({ audio: true })` to verify capture works, measures
the audio level using Web Audio APIs, enumerates all available
audio input devices, and optionally records the audio so the user
can listen to it afterwards.

This method does **not** dial (`client.newCall()` is not called) —
it calls `getUserMedia({ audio: true })` for permission + device
check, then runs a Web Audio `AnalyserNode` for level measurement.
No SIP signaling or `destinationNumber` is required.

#### Parameters

| Name      | Type                                                                                                                        | Description                                                |
| :-------- | :-------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------- |
| `options` | [`RunMicrophoneCheckOptions`](https://developers.telnyx.com/development/webrtc/js-sdk/interfaces/runmicrophonecheckoptions) | Options for the microphone check. All fields are optional. |

#### Returns

`Promise`\<`PreCallDiagnosticReport`\>

A promise that resolves with the `PreCallDiagnosticReport`.

**`Examples`**

Zero-arg form — run with defaults (active capture enabled):

```js
const report = await client.runMicrophoneCheck();
console.log(report.microphone?.isPermissionGrantedCurrently);
console.log(report.microphone?.devices);
console.log(report.microphone?.audioLevelStats);
```

With recording enabled (user can listen to it afterwards):

```js
const report = await client.runMicrophoneCheck({
  durationMs: 5000,
  record: true,
  warnOnRecording: (notice) => {
    showRecordingWarning(notice);
  },
});
```

---

### runNetworkCheck

▸ **runNetworkCheck**(`options?`): `Promise`\<`PreCallDiagnosticReport`\>

Runs a network/ICE check using the `PreCallDiagnostic` framework.

This method tests each configured ICE server URL independently using a
real, short diagnostic call. Each call stays active for three seconds and
all calls run concurrently to keep the total check duration bounded.
TURN URLs force relay policy to verify that the relay is actually usable.

Results from every call are combined under `serverTests` so a
failed server does not hide successful servers (and vice versa).

#### Parameters

| Name      | Type                                                                                                              | Description                                             |
| :-------- | :---------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------ |
| `options` | [`RunNetworkCheckOptions`](https://developers.telnyx.com/development/webrtc/js-sdk/readme#runnetworkcheckoptions) | Options for the network check. All fields are optional. |

#### Returns

`Promise`\<`PreCallDiagnosticReport`\>

A promise that resolves with the `PreCallDiagnosticReport`.

**`Examples`**

Zero-arg form — run with the client's default ICE servers:

```js
const report = await client.runNetworkCheck();
console.log(report.serverTests);
```

With custom ICE servers:

```js
const report = await client.runNetworkCheck({
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
});
```

---

### runPreCall

▸ **runPreCall**(`options?`): `Promise`\<`PreCallDiagnosticReport`\>

Runs a pre-call diagnostic using the new `PreCallDiagnostic` framework.

This method creates a temporary diagnostic call to probe network, ICE,
audio flow, and microphone conditions before placing a real call. The
diagnostic call is automatically cleaned up (hung up) on completion
unless `autoHangup` is set to `false`.

The client's existing ICE servers and audio constraints are reused
unless explicitly overridden via `options`.

`destinationNumber` is optional — when omitted, the diagnostic call
dials a sensible default (`'+1-872-231-5806'`).

`durationMs` controls the post-establishment sampling window and starts
only after the diagnostic call is established. Call setup is bounded by
an internal SDK deadline.

#### Parameters

| Name      | Type                                                                                                        | Description                                                                                                        |
| :-------- | :---------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------- |
| `options` | [`RunPreCallOptions`](https://developers.telnyx.com/development/webrtc/js-sdk/interfaces/runprecalloptions) | Options for the pre-call diagnostic. All fields are optional; `destinationNumber` defaults to `'+1-872-231-5806'`. |

#### Returns

`Promise`\<`PreCallDiagnosticReport`\>

A promise that resolves with the `PreCallDiagnosticReport`.

**`Examples`**

Zero-arg form — run with all defaults:

```js
const report = await client.runPreCall();
console.log(report.verdict); // => 'ready' | 'degraded' | 'blocked' | 'inconclusive'
```

With an explicit destination:

```js
const report = await client.runPreCall({
  destinationNumber: '+155****4567',
});
```

Override the sampling duration:

```js
const report = await client.runPreCall({
  durationMs: 3000,
});
```

Custom ICE servers (diagnostic-only, does not mutate client config):

```js
const report = await client.runPreCall({
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
});
```

---

### serverDisconnect

▸ **serverDisconnect**(): `Promise`\<`void`\>

Server-initiated disconnect (e.g. PUNT message).
Purges all calls locally without sending BYE — server side may already be gone.

#### Returns

`Promise`\<`void`\>

#### Inherited from

TelnyxRTCClient.serverDisconnect

---

### setAudioSettings

▸ **setAudioSettings**(`settings`): `Promise`\<`MediaTrackConstraints`\>

Sets the default `audio` constraints for your client. [See here](https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints#Properties_of_audio_tracks) for further details.

Note: It's a common behaviour, in WebRTC applications,
to persist devices user's selection to then reuse them across visits.
Due to a Webkit’s security protocols, Safari generates random `deviceId` on each page load.
To avoid this issue you can specify two additional properties
`micId` and `micLabel` in the constraints input parameter.
The client will use these values to assure the microphone you want to use is available
by matching both id and label with the device list retrieved from the browser.

#### Parameters

| Name       | Type             | Description                                                                                                                                         |
| :--------- | :--------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- |
| `settings` | `IAudioSettings` | [MediaTrackConstraints](https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints) object with the addition of `micId` and `micLabel`. |

#### Returns

`Promise`\<`MediaTrackConstraints`\>

`Promise<MediaTrackConstraints>` Audio constraints applied to the client.

**`Examples`**

Set microphone by `id` and `label` with the `echoCancellation` flag turned off:

```js
// within an async function
const constraints = await client.setAudioSettings({
  micId: '772e94959e12e589b1cc71133d32edf543d3315cfd1d0a4076a60601d4ff4df8',
  micLabel: 'Internal Microphone (Built-in)',
  echoCancellation: false,
});
```

#### Inherited from

TelnyxRTCClient.setAudioSettings

---

### setPingReceived

▸ **setPingReceived**(): `void`

A server telnyx_rtc.ping arrived. Its log line is the keepalive line that
telemetry drops by exact match (contract 1.7): log it only here.

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.setPingReceived

---

### startSignalingHealthMonitor

▸ **startSignalingHealthMonitor**(): `void`

Start the signaling health monitor. Called when a call becomes active
or on reconnect if calls exist.

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.startSignalingHealthMonitor

---

### stopSignalingHealthMonitor

▸ **stopSignalingHealthMonitor**(): `void`

Stop the signaling health monitor. Called when no active calls remain
or on disconnect.

#### Returns

`void`

#### Inherited from

TelnyxRTCClient.stopSignalingHealthMonitor

---

### triggerIceRestart

▸ **triggerIceRestart**(`callId`): `TriggerIceRestartResult`

Trigger ICE restart on the call identified by callId.
Called by the health monitor when media/peer is unhealthy but
signaling is healthy.

#### Parameters

| Name     | Type     |
| :------- | :------- |
| `callId` | `string` |

#### Returns

`TriggerIceRestartResult`

#### Inherited from

TelnyxRTCClient.triggerIceRestart

---

### keepConnectionWarm

▸ `Static` **keepConnectionWarm**(`options?`): () => `void`

Keeps the path to the signaling host warm while the page waits to connect: runs
`prepareConnection()` now and again every `intervalMs` (default 50 s, under the minute a
browser keeps a resolved name), with the same `host`, `env` and `region`. Call it at page
load when the connect may come much later, and call the returned function to stop once the
client has connected. One `HEAD` request per interval per open tab; never throws.

#### Parameters

| Name      | Type                         | Description                                                                                                                                               |
| :-------- | :--------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `options` | `IKeepConnectionWarmOptions` | The `host`, `env` and `region` the client will be constructed with, plus `intervalMs`. Optional; the defaults are the production anycast host every 50 s. |

#### Returns

`fn`

A function that stops the repetition.

▸ (): `void`

Keeps the path to the signaling host warm while the page waits to connect: runs
`prepareConnection()` now and again every `intervalMs` (default 50 s, under the minute a
browser keeps a resolved name), with the same `host`, `env` and `region`. Call it at page
load when the connect may come much later, and call the returned function to stop once the
client has connected. One `HEAD` request per interval per open tab; never throws.

##### Returns

`void`

A function that stops the repetition.

**`Examples`**

```js
const stopWarming = TelnyxRTC.keepConnectionWarm({ region: Region.EU });
// later
const client = new TelnyxRTC({ login_token, region: Region.EU });
client.connect();
stopWarming();
```

**`Examples`**

```js
const stopWarming = TelnyxRTC.keepConnectionWarm({ region: Region.EU });
// later
const client = new TelnyxRTC({ login_token, region: Region.EU });
client.connect();
stopWarming();
```

---

### prepareConnection

▸ `Static` **prepareConnection**(`options?`): `Promise`\<`boolean`\>

Warms up the path to the signaling host before any client exists: resolves the name,
opens TCP and completes the TLS handshake with one `HEAD` request, so a later `connect()`
starts with the address in the browser's DNS cache (about a minute) and the certificate
validated. Call it at page load when the user may place a call later; it needs no
credentials and no `TelnyxRTC` instance, and may be repeated.

#### Parameters

| Name      | Type                        | Description                                                                                                                 |
| :-------- | :-------------------------- | :-------------------------------------------------------------------------------------------------------------------------- |
| `options` | `IPrepareConnectionOptions` | The `host`, `env` and `region` the client will be constructed with. Optional; the defaults are the production anycast host. |

#### Returns

`Promise`\<`boolean`\>

Resolves `true` when the handshake completed, `false` when the host could not be
reached or `fetch` is unavailable. Never rejects.

**`Examples`**

```js
TelnyxRTC.prepareConnection();
TelnyxRTC.prepareConnection({ region: Region.EU });
TelnyxRTC.prepareConnection({ env: 'development' });
```

---

### webRTCInfo

▸ `Static` **webRTCInfo**(): `string` \| `IWebRTCInfo`

Checks if the running browser has support for TelnyRTC

#### Returns

`string` \| `IWebRTCInfo`

An object with WebRTC browser support information or a string error message.

**`Examples`**

Check if your browser supports TelnyxRTC

```js
const info = TelnyxRTC.webRTCInfo();
const isWebRTCSupported = info.supportWebRTC;
console.log(isWebRTCSupported); // => true
```

#### Error handling

An error message will be returned if your browser doesn't support TelnyxRTC

```js
const info = TelnyxRTC.webRTCInfo();
if (!info.supportWebRTC) {
  console.error(info); // => 'This browser does not support @telnyx/webrtc. To see browser support list: `TelnyxRTC.webRTCSupportedBrowserList()'
}
```

---

### webRTCSupportedBrowserList

▸ `Static` **webRTCSupportedBrowserList**(): `IWebRTCSupportedBrowser`[]

Returns the WebRTC supported browser list.

The following table indicates the browsers supported by TelnyxRTC.
We support the most recent (N) versions of these browsers unless otherwise indicated.

|         | Chrome | Firefox | Safari | Edge |
| ------- | ------ | ------- | ------ | ---- |
| Android | [-]    | [-]     | [ ]    | [ ]  |
| iOS     | [ ]    | [ ]     | [x]    | [ ]  |
| Linux   | [x]    | [-]     | [ ]    | [ ]  |
| MacOS   | [x]    | [-]     | [x]    | [-]  |
| Windows | [x]    | [-]     | [ ]    | [-]  |

#### Legend

[x] supports audio and video
[-] supports only audio
[ ] not supported

#### Returns

`IWebRTCSupportedBrowser`[]

An array with supported operational systems and browsers.

**`Examples`**

```js
const browserList = TelnyxRTC.webRTCSupportedBrowserList();
console.log(browserList); // => [{"operationSystem": "Android", "supported": [{"browserName": "Chrome", "features": ["video", "audio"], "supported": "full"},{...}]
```
