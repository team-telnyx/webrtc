import TelnyxRTCClient from './Modules/Verto';
import { ICallOptions, IClientOptions } from './utils/interfaces';
import {
  getWebRTCInfo,
  getWebRTCSupportedBrowserList,
} from './Modules/Verto/webrtc/helpers';
import {
  IWebRTCInfo,
  IWebRTCSupportedBrowser,
} from './Modules/Verto/webrtc/interfaces';
import logger from './Modules/Verto/util/logger';
import RegistrationTimings from './Modules/Verto/util/RegistrationTimings';
import {
  prepareConnection,
  keepConnectionWarm,
  IPrepareConnectionOptions,
  IKeepConnectionWarmOptions,
} from './Modules/Verto/util/prepareConnection';
import { PreCallDiagnostic } from './PreCallDiagnostic';
import type {
  PreCallDiagnosticOptions,
  PreCallDiagnosticReport,
} from './PreCallDiagnostic/types';

import * as pkg from '../package.json';

/**
 * Default destination number for `runPreCall()` when the caller omits
 * `destinationNumber`. Mirrors Twilio's `Device.runPreflight(token, options?)`
 * zero-arg shape — callers can run a pre-call diagnostic without knowing
 * a specific test number.
 */
const DEFAULT_PRECALL_DESTINATION = '+1-872-231-5806';

/**
 * Options for the `TelnyxRTC.runPreCall()` public method.
 *
 * `runPreCall` maps these into the internal `PreCallDiagnosticOptions`
 * internally, reusing the client's existing configuration where
 * appropriate (e.g. caller name/number, audio constraints, ICE servers).
 *
 * `destinationNumber` is optional — when omitted, the diagnostic call
 * dials a sensible default (`'+1-872-231-5806'`). This mirrors the
 * zero-arg shape of Twilio's `Device.runPreflight(token, options?)`.
 */
export interface RunPreCallOptions {
  /**
   * The destination number to dial for the diagnostic call.
   * Optional; defaults to `'+1-872-231-5806'` when omitted.
   */
  destinationNumber?: string;
  /**
   * Post-establishment sampling window in ms. The timer starts **only**
   * after the call reaches the established state. If establishment
   * never completes, this timer is never started. Default: ~5000.
   */
  durationMs?: number;
  /**
   * Custom ICE servers for the diagnostic call only (folded VSDK-308).
   *
   * When provided, these ICE servers are used for the temporary
   * diagnostic call and do not mutate or override the client's
   * configured ICE servers. When omitted, the diagnostic call uses
   * the client's existing ICE server configuration, matching normal
   * call behavior. Takes precedence over the client's ICE servers but
   * not over an explicit `rtcConfig` override.
   */
  iceServers?: RTCIceServer[];
}

/**
 * Options for the `TelnyxRTC.runNetworkCheck()` public method.
 *
 * This is a narrow version of `RunPreCallOptions` that only exposes
 * the ICE/network-relevant fields. Per-call network quality is included in
 * each ICE server result; the microphone module is disabled.
 *
 * The ICE module always runs inside `runNetworkCheck()` — callers cannot
 * opt out of it from the public API (VSDK-412 Gap 3).
 */
export type RunNetworkCheckOptions = Pick<RunPreCallOptions, 'iceServers'>;

/**
 * Options for the `TelnyxRTC.runMicrophoneCheck()` public method.
 *
 * This is a narrow version of `RunPreCallOptions` that only exposes
 * the microphone-relevant fields. When `runMicrophoneCheck` is called,
 * the other modules (ICE and network) are disabled.
 *
 * The microphone module always runs inside `runMicrophoneCheck()` —
 * callers cannot opt out of it from the public API (VSDK-412 Gap 3).
 *
 * Recording is opt-in and defaults to `false` so the zero-argument path does
 * not silently record the user. Successful recordings are played back
 * automatically. Callers can pass `warnOnRecording` to display a warning
 * immediately before recording starts.
 */
export interface RunMicrophoneCheckOptions extends Pick<
  RunPreCallOptions,
  'durationMs'
> {
  /**
   * Audio level at or above which the microphone is considered non-silent.
   * Clamped to the range 0–1. Default: `0.01`.
   */
  silenceThreshold?: number;

  /**
   * Whether to record the microphone audio during the check so the
   * user can listen to it afterwards. Defaults to `false`.
   */
  record?: boolean;

  /**
   * Optional callback invoked immediately before recording starts. It
   * receives `MICROPHONE_RECORDING_NOTICE`, allowing the application to
   * display a warning to the user.
   */
  warnOnRecording?: (notice: string) => void;
}

/**
 * The `TelnyxRTC` client connects your application to the Telnyx backend,
 * enabling you to make outgoing calls and handle incoming calls.
 *
 * @examples
 *
 * ```js
 * // Initialize the client
 * const client = new TelnyxRTC({
 *   // Use a JWT to authenticate (recommended)
 *   login_token: login_token,
 *   // or use your Connection credentials
 *   //  login: username,
 *   //  password: password,
 * });
 *
 * // Attach event listeners
 * client
 *   .on('telnyx.ready', () => console.log('ready to call'))
 *   .on('telnyx.notification', (notification) => {
 *     console.log('notification:', notification);
 *   });
 *
 * // Connect and login
 * client.connect();
 *
 * // You can call client.disconnect() when you're done.
 * // Note: When you call `client.disconnect()` you need to remove all ON event methods you've had attached before.
 *
 * // Disconnecting and Removing listeners.
 * client.disconnect();
 * client.off('telnyx.ready');
 * client.off('telnyx.notification');
 * ```
 *
 * @category Client
 */
export class TelnyxRTC extends TelnyxRTCClient {
  /**
   * Creates a new `TelnyxRTC` instance with the provided options.
   *
   * @param options Options for initializing a client
   *
   * @examples
   *
   * Authenticating with a JSON Web Token:
   *
   * ```javascript
   * const client = new TelnyxRTC({
   *   login_token: login_token,
   * });
   * ```
   *
   * Authenticating with username and password credentials:
   *
   * ```js
   * const client = new TelnyxRTC({
   *   login: username,
   *   password: password,
   * });
   * ```
   *
   * #### Custom ringtone and ringback
   *
   * Custom ringback and ringtone files can be a wav/mp3 in your local public folder
   * or a file hosted on a CDN, ex: https://cdn.company.com/sounds/call.mp3.
   *
   * To use the `ringbackFile`, make sure the "Generate Ringback Tone" option is **disabled**
   * in your [Telnyx Portal connection](https://portaldev.telnyx.com/#/app/connections)
   * configuration (Inbound tab.)
   *
   * ```js
   * const client = new TelnyxRTC({
   *   login_token: login_token,
   *   ringtoneFile: './sounds/incoming_call.mp3',
   *   ringbackFile: './sounds/ringback_tone.mp3',
   * });
   * ```
   *
   * #### To hear/view calls in the browser, you'll need to specify an HTML media element:
   *
   *```js
   * client.remoteElement = 'remoteMedia';
   *```
   *
   * The corresponding HTML:
   *
   *```html
   * <audio id="remoteMedia" autoplay="true" />
   * <!-- or for video: -->
   * <!-- <video id="remoteMedia" autoplay="true" playsinline="true" /> -->
   *```
   */
  constructor(options: IClientOptions) {
    const registrationTimings = new RegistrationTimings(pkg.version);
    super(options);
    this._registrationTimings = registrationTimings;
    registrationTimings.clientId = this.uuid;
    logger.info(`SDK version: ${pkg.version}`);
    registrationTimings.mark('TelnyxRTC constructor complete');
  }

  /**
   * Makes a new outbound call.
   *
   * @param options Options object for a new call.
   *
   * @return The new outbound `Call` object.
   *
   * @examples
   *
   * Making an outbound call to `+1 856-444-0362` using default values from the client:
   *
   * ```js
   * const call = client.newCall({
   *   destinationNumber: '+18564440362',
   *   callerNumber: '+15551231234'
   * });
   * ```
   *
   * You can omit `callerNumber` when dialing a SIP address:
   *
   * ```js
   * const call = client.newCall({
   *  destinationNumber: 'sip:example-sip-username@voip-provider.example.net'
   * });
   * ```
   *
   * If you are making calls from one Telnyx connection to another, you may specify just the SIP username:
   *
   * ```js
   * const call = client.newCall({
   *  destinationNumber: 'telnyx-sip-username' // This is equivalent to 'sip:telnyx-sip-username@sip.telnyx.com'
   * });
   * ```
   *
   * ### Error handling
   *
   * An error will be thrown if `destinationNumber` is not specified.
   *
   * ```js
   * const call = client.newCall().catch(console.error);
   * // => `destinationNumber is required`
   * ```
   * 
   * ### Setting Custom Headers
   * 
   * ```js
   * 
   * client.newCall({
   *  destinationNumber: '18004377950',
   * 
   *  callerNumber: '155531234567',
   * 
   *  customHeaders: [ {name: "X-Header", value: "value" } ] 
   * });
   * ```

   * ### Emergency Calls (911 / 933)
   *
   * An emergency call is an ordinary outbound call to an emergency number. Nothing in the client
   * treats it specially: the platform classifies the destination, routes it to the emergency carrier
   * and locates the caller. Two things on the call matter:
   *
   * - `callerNumber` identifies the caller. The platform uses it to find the emergency address
   *   registered on that number and gives it to the emergency service as the callback number, so it
   *   must be a number on your account with emergency services enabled, in `+E.164` form. A Caller ID
   *   Override on the connection can replace it: an override that applies to emergency calls
   *   (`always`, `emergency`) does so unconditionally, and a `normal` override is used as the fallback
   *   when `callerNumber` is not a valid number. Leave the override off on connections that place
   *   emergency calls.
   * - `customHeaders` can carry the caller's coordinates as `X-Latitude` / `X-Longitude`, for callers
   *   whose location differs from the address registered on the number. This is Telnyx's built-in
   *   geolocation for emergency calls, available for U.S. destinations, and it has to be enabled by
   *   Telnyx support (PIDF-LO) on the number used as `callerNumber` before the coordinates are used to
   *   route the call. Forwarding the headers alone does not locate the caller; validate with a `933`
   *   test and listen for the location readback.
   *
   * Never test with `911`. Dial `933`: it takes the same path and reads the location back without
   * dispatching anyone. Emergency calls from a number without emergency services enabled are treated
   * as unregistered and charged a penalty.
   *
   * ```js
   * navigator.geolocation.getCurrentPosition(({ coords }) => {
   *   client.newCall({
   *     destinationNumber: '933',
   *     callerNumber: '+13125550100',
   *     customHeaders: [
   *       { name: 'X-Latitude', value: coords.latitude.toFixed(6) },
   *       { name: 'X-Longitude', value: coords.longitude.toFixed(6) },
   *     ],
   *   });
   * });
   * ```
   *
   * The emergency service calls back `callerNumber`, as an ordinary inbound call to that number —
   * not to the browser session. Route it to something always answered. Keep `call.id` and
   * `call.telnyxIDs` from the call: they match the `webrtc` detail record (`call_id`, `telnyx_leg_id`)
   * and let Telnyx support confirm what reached the emergency carrier. The account notification
   * "Emergency Number Dialed" can alert you per number.
   *
   * ### Setting Preferred Codec
   *
   * You can pass `preferred_codecs` to the `newCall` method to set codec preference during the call.
   *
   * `preferred_codecs` is a sub-array of the codecs returned by [RTCRtpReceiver.getCapabilities('audio')](https://developer.mozilla.org/en-US/docs/Web/API/RTCRtpReceiver/getCapabilities_static#codecs)
   *
   * ```js
   * const allCodecs = RTCRtpReceiver.getCapabilities('audio').codecs;
   *
   * const PCMACodec = allCodecs.find((c) => c.mimeType.toLowerCase().includes('pcma'));
   *
   * client.newCall({
   *  destinationNumber: 'xxx',
   *  preferred_codecs: [PCMACodec],
   * });
   * ```
   * 
   * ### Linking a call to an existing call
   *
   * Pass `linkTo` with the `call_control_id` of a call that is already in progress on Telnyx (for example the customer leg of a contact-center call). The SDK sends it as `link_to` on the invite so Telnyx can place the new call on the same media instance as the linked call. Nothing is sent when `linkTo` is not set.
   *
   * ```js
   * client.newCall({
   *   destinationNumber: 'sip:agent-queue@sip.telnyx.com',
   *   linkTo: 'v3:7Jg2kd8bK9u2Q0qWw1yGgQgQ8p0M3wZtVt3dX5cZ9n9mYy6w8f6rQg',
   * });
   * ```
   *
   * ### Warming up the connection
   *
   * `TelnyxRTC.prepareConnection()` is a static method: call it as soon as the page loads, before
   * a client exists, when the user may place a call later. One `HEAD` request to the signaling host
   * resolves its name, opens TCP and completes the TLS handshake, so `connect()` starts with the
   * address in the browser's DNS cache and the certificate already validated. Pass the same `env`,
   * `region` or `host` you will construct the client with; the defaults target the production
   * anycast host. It never throws: the promise resolves `true` when the handshake completed and
   * `false` otherwise. Browsers keep a resolved address for about a minute, so one call only
   * helps a `connect()` that follows within that window.
   *
   * ```js
   * // right before connecting
   * await TelnyxRTC.prepareConnection({ region: Region.EU });
   * const client = new TelnyxRTC({ login_token, region: Region.EU });
   * client.connect();
   * ```
   *
   * When the connect may come much later, for example an agent console that is open all day,
   * `TelnyxRTC.keepConnectionWarm()` repeats the warm-up every 50 s (under the browser's DNS
   * cache) until the function it returns is called:
   *
   * ```js
   * // at page load
   * const stopWarming = TelnyxRTC.keepConnectionWarm({ region: Region.EU });
   *
   * // later, when the user wants to call
   * const client = new TelnyxRTC({ login_token, region: Region.EU });
   * client.connect();
   * stopWarming();
   * ```
   *
   * ### ICE Candidate Prefetching
   * 
   * ICE candidate prefetching is disabled by default. To opt in, pass
   * `prefetchIceCandidates: true` to `newCall`. This pre-gathers one ICE candidate set when the
   * `RTCPeerConnection` is created, before `setLocalDescription` is called.
   *
   * ```js
   * client.newCall({
   *  destinationNumber: 'xxx',
   *  prefetchIceCandidates: true,
   * });
   * ```
   * 
   * ### Trickle ICE
   * 
   * Trickle ICE can be enabled by passing `trickleIce` to the `newCall` method.
   * example:
   * ```js
   * client.newCall({
   *  destinationNumber: 'xxx',
   *  trickleIce: true,
   * });
   * ```
   * 
   * ### Call Recovery and `recoveredCallId`
   *
   * When a call is recovered after a network reconnection (reattach), the SDK
   * creates a new call object and sets `recoveredCallId` to the ID of the ended call.
   * Use this to correlate the new call with the old one and avoid duplicate UI elements:
   *
   * ```js
   * client.on('telnyx.notification', (notification) => {
   *   if (notification.type === 'callUpdate') {
   *     const call = notification.call;
   *     if (call.recoveredCallId) {
   *       // This call replaced a previous call after recovery.
   *       // Remove the old dialer/UI for call.recoveredCallId
   *       removeDialer(call.recoveredCallId);
   *     }
   *   }
   * });
   * ```
   *
   * ### Voice Isolation
   *
   * Voice isolation options can be set by passing an `audio` object to the `newCall` method. This property controls the settings of a MediaStreamTrack object. For reference on available audio constraints, see [MediaTrackConstraints](https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints).
   * example:
   * ```js
   * client.newCall({
   *  destinationNumber: 'xxx',
   *  audio: {
   *    echoCancellation: true,
   *    noiseSuppression: true,
   *    autoGainControl: true
   *  },
   * });
   * ```
   */
  newCall(options: ICallOptions) {
    return super.newCall(options);
  }

  /**
   * Runs a pre-call diagnostic using the new `PreCallDiagnostic` framework.
   *
   * This method creates a temporary diagnostic call to probe network, ICE,
   * audio flow, and microphone conditions before placing a real call. The
   * diagnostic call is automatically cleaned up (hung up) on completion
   * unless `autoHangup` is set to `false`.
   *
   * The client's existing ICE servers and audio constraints are reused
   * unless explicitly overridden via `options`.
   *
   * `destinationNumber` is optional — when omitted, the diagnostic call
   * dials a sensible default (`'+1-872-231-5806'`).
   *
   * `durationMs` controls the post-establishment sampling window and starts
   * only after the diagnostic call is established. Call setup is bounded by
   * an internal SDK deadline.
   *
   * @param options Options for the pre-call diagnostic. All fields are
   *   optional; `destinationNumber` defaults to `'+1-872-231-5806'`.
   * @returns A promise that resolves with the `PreCallDiagnosticReport`.
   *
   * @examples
   *
   * Zero-arg form — run with all defaults:
   *
   * ```js
   * const report = await client.runPreCall();
   * console.log(report.verdict); // => 'ready' | 'degraded' | 'blocked' | 'inconclusive'
   * ```
   *
   * With an explicit destination:
   *
   * ```js
   * const report = await client.runPreCall({
   *   destinationNumber: '+155****4567',
   * });
   * ```
   *
   * Override the sampling duration:
   *
   * ```js
   * const report = await client.runPreCall({
   *   durationMs: 3000,
   * });
   * ```
   *
   * Custom ICE servers (diagnostic-only, does not mutate client config):
   *
   * ```js
   * const report = await client.runPreCall({
   *   iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
   * });
   * ```
   */
  async runPreCall(
    options: RunPreCallOptions = {}
  ): Promise<PreCallDiagnosticReport> {
    const diagnosticOptions: PreCallDiagnosticOptions = {
      client: this,
      destinationNumber:
        options.destinationNumber ?? DEFAULT_PRECALL_DESTINATION,
      durationMs: options.durationMs,
      // All diagnostic modules always run inside runPreCall() (VSDK-412 spec).
      // Module toggles are not part of the public surface for runPreCall.
      ice: true,
      network: true,
      // Microphone capture and audio-level measurement now run whenever the
      // module is enabled. Recording remains disabled by default.
      microphone: true,
      mode: 'full',
      // Reuse client's ICE servers unless overridden via iceServers.
      // options.iceServers is diagnostic-only and must not mutate client config.
      rtcConfig: {
        iceServers: options.iceServers ?? this.iceServers,
      },
    };

    const diagnostic = new PreCallDiagnostic(diagnosticOptions);
    return diagnostic.run();
  }

  /**
   * Runs a network/ICE check using the `PreCallDiagnostic` framework.
   *
   * This method tests each configured ICE server URL independently using a
   * real, short diagnostic call. Each call stays active for three seconds and
   * all calls run concurrently to keep the total check duration bounded.
   * TURN URLs force relay policy to verify that the relay is actually usable.
   *
   * Results from every call are combined under `serverTests` so a
   * failed server does not hide successful servers (and vice versa).
   *
   * @param options Options for the network check. All fields are optional.
   * @returns A promise that resolves with the `PreCallDiagnosticReport`.
   *
   * @examples
   *
   * Zero-arg form — run with the client's default ICE servers:
   *
   * ```js
   * const report = await client.runNetworkCheck();
   * console.log(report.serverTests);
   * ```
   *
   * With custom ICE servers:
   *
   * ```js
   * const report = await client.runNetworkCheck({
   *   iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
   * });
   * ```
   */
  async runNetworkCheck(
    options: RunNetworkCheckOptions = {}
  ): Promise<PreCallDiagnosticReport> {
    const diagnosticOptions: PreCallDiagnosticOptions = {
      client: this,
      destinationNumber: DEFAULT_PRECALL_DESTINATION,
      // ICE and per-server network measurements run for every short call.
      // Callers cannot opt out from the public API.
      ice: true,
      network: true,
      microphone: false,
      // Network-only mode places one fixed three-second call per ICE URL.
      mode: 'network-only',
      // Reuse client's ICE servers unless overridden via iceServers.
      // options.iceServers is diagnostic-only and must not mutate client config.
      rtcConfig: {
        iceServers: options.iceServers ?? this.iceServers,
      },
    };

    const diagnostic = new PreCallDiagnostic(diagnosticOptions);
    return diagnostic.run();
  }

  /**
   * Runs a microphone check using the `PreCallDiagnostic` framework.
   *
   * This method performs an active microphone check: it calls
   * `getUserMedia({ audio: true })` to verify capture works, measures
   * the audio level using Web Audio APIs, enumerates all available
   * audio input devices, and optionally records the audio so the user
   * can listen to it afterwards.
   *
   * This method does **not** dial (`client.newCall()` is not called) —
   * it calls `getUserMedia({ audio: true })` for permission + device
   * check, then runs a Web Audio `AnalyserNode` for level measurement.
   * No SIP signaling or `destinationNumber` is required.
   *
   * @param options Options for the microphone check. All fields are optional.
   * @returns A promise that resolves with the `PreCallDiagnosticReport`.
   *
   * @examples
   *
   * Zero-arg form — run with defaults (active capture enabled):
   *
   * ```js
   * const report = await client.runMicrophoneCheck();
   * console.log(report.microphone?.isPermissionGrantedCurrently);
   * console.log(report.microphone?.devices);
   * console.log(report.microphone?.audioLevelStats);
   * ```
   *
   * With recording enabled (user can listen to it afterwards):
   *
   * ```js
   * const report = await client.runMicrophoneCheck({
   *   durationMs: 5000,
   *   record: true,
   *   warnOnRecording: (notice) => {
   *     showRecordingWarning(notice);
   *   },
   * });
   * ```
   */
  async runMicrophoneCheck(
    options: RunMicrophoneCheckOptions = {}
  ): Promise<PreCallDiagnosticReport> {
    const diagnosticOptions: PreCallDiagnosticOptions = {
      client: this,
      // Module gating: only microphone enabled, others disabled.
      // Microphone always runs in runMicrophoneCheck() — callers cannot
      // opt out from the public API (VSDK-412 Gap 3).
      ice: false,
      network: false,
      // Active capture and audio-level measurement run whenever the module is
      // enabled. Recording remains an explicit opt-in and successful
      // recordings are played back automatically.
      // Map the public `durationMs` (inherited from RunPreCallOptions) to
      // the microphone module's `sampleDurationMs` so the user's chosen
      // sampling window is honored in microphone-only mode. Without this
      // the module always falls back to its hardcoded default (2000ms)
      // regardless of what the caller passes (VSDK-412 round-6 review:
      // "durationMs is ignored in microphone-only mode").
      microphone: {
        sampleDurationMs: options.durationMs,
        silenceThreshold: options.silenceThreshold,
        record: options.record ?? false,
        warnOnRecording: options.warnOnRecording,
      },
      // microphone-only mode: skip client.newCall() — run getUserMedia +
      // Web Audio level analysis directly without dialing.
      mode: 'microphone-only',
    };

    const diagnostic = new PreCallDiagnostic(diagnosticOptions);
    return diagnostic.run();
  }

  /**
   * Warms up the path to the signaling host before any client exists: resolves the name,
   * opens TCP and completes the TLS handshake with one `HEAD` request, so a later `connect()`
   * starts with the address in the browser's DNS cache (about a minute) and the certificate
   * validated. Call it at page load when the user may place a call later; it needs no
   * credentials and no `TelnyxRTC` instance, and may be repeated.
   *
   * @param options The `host`, `env` and `region` the client will be constructed with. Optional;
   * the defaults are the production anycast host.
   * @return Resolves `true` when the handshake completed, `false` when the host could not be
   * reached or `fetch` is unavailable. Never rejects.
   *
   * @examples
   *
   * ```js
   * TelnyxRTC.prepareConnection();
   * TelnyxRTC.prepareConnection({ region: Region.EU });
   * TelnyxRTC.prepareConnection({ env: 'development' });
   * ```
   */
  public static prepareConnection(
    options: IPrepareConnectionOptions = {}
  ): Promise<boolean> {
    return prepareConnection(options);
  }

  /**
   * Keeps the path to the signaling host warm while the page waits to connect: runs
   * `prepareConnection()` now and again every `intervalMs` (default 50 s, under the minute a
   * browser keeps a resolved name), with the same `host`, `env` and `region`. Call it at page
   * load when the connect may come much later, and call the returned function to stop once the
   * client has connected. One `HEAD` request per interval per open tab; never throws.
   *
   * @param options The `host`, `env` and `region` the client will be constructed with, plus
   * `intervalMs`. Optional; the defaults are the production anycast host every 50 s.
   * @return A function that stops the repetition.
   *
   * @examples
   *
   * ```js
   * const stopWarming = TelnyxRTC.keepConnectionWarm({ region: Region.EU });
   * // later
   * const client = new TelnyxRTC({ login_token, region: Region.EU });
   * client.connect();
   * stopWarming();
   * ```
   */
  public static keepConnectionWarm(
    options: IKeepConnectionWarmOptions = {}
  ): () => void {
    return keepConnectionWarm(options);
  }

  /**
   * Checks if the running browser has support for TelnyRTC
   *
   * @return An object with WebRTC browser support information or a string error message.
   *
   * @examples
   *
   * Check if your browser supports TelnyxRTC
   *
   * ```js
   * const info = TelnyxRTC.webRTCInfo();
   * const isWebRTCSupported = info.supportWebRTC;
   * console.log(isWebRTCSupported); // => true
   * ```
   *
   * #### Error handling
   *
   * An error message will be returned if your browser doesn't support TelnyxRTC
   *
   * ```js
   * const info = TelnyxRTC.webRTCInfo();
   * if (!info.supportWebRTC) {
   *   console.error(info) // => 'This browser does not support @telnyx/webrtc. To see browser support list: `TelnyxRTC.webRTCSupportedBrowserList()'
   * }
   * ```
   */
  public static webRTCInfo(): IWebRTCInfo | string {
    return getWebRTCInfo();
  }

  /**
   * Returns the WebRTC supported browser list.
   *
   * The following table indicates the browsers supported by TelnyxRTC.
   * We support the most recent (N) versions of these browsers unless otherwise indicated.
   *
   * |         | Chrome | Firefox | Safari | Edge |
   * |---------|--------|---------|--------|------|
   * | Android |  [-]   |   [-]   |  [ ]   | [ ]  |
   * | iOS     |  [ ]   |   [ ]   |  [x]   | [ ]  |
   * | Linux   |  [x]   |   [-]   |  [ ]   | [ ]  |
   * | MacOS   |  [x]   |   [-]   |  [x]   | [-]  |
   * | Windows |  [x]   |   [-]   |  [ ]   | [-]  |
   *
   * #### Legend
   * [x] supports audio and video
   * [-] supports only audio
   * [ ] not supported
   *
   * @return An array with supported operational systems and browsers.
   *
   * @examples
   *
   * ```js
   * const browserList = TelnyxRTC.webRTCSupportedBrowserList();
   * console.log(browserList) // => [{"operationSystem": "Android", "supported": [{"browserName": "Chrome", "features": ["video", "audio"], "supported": "full"},{...}]
   * ```
   */
  public static webRTCSupportedBrowserList(): Array<IWebRTCSupportedBrowser> {
    return getWebRTCSupportedBrowserList();
  }
}
export default TelnyxRTC;
