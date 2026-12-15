import logger from '../util/logger';
import { createTelnyxError, createTelnyxWarning } from '../util/errors';
import BrowserSession from '../BrowserSession';
import Call from './Call';
import { callMarkName } from './CallEstablishmentTimings';
import { checkSubscribeResponse } from './helpers';
import { Result } from '../messages/Verto';
import {
  SwEvent,
  SESSION_NOT_REATTACHED,
  UNKNOWN_REATTACHED_SESSION,
  LOGIN_FAILED,
  GATEWAY_FAILED,
  RECONNECTION_EXHAUSTED,
  SUBSCRIBE_FAILED,
} from '../util/constants';
import {
  VertoMethod,
  NOTIFICATION_TYPE,
  GatewayStateType,
  Direction,
} from './constants';
import { trigger, deRegister } from '../services/Handler';
import { State, ConferenceAction } from './constants';
import { MCULayoutEventHandler } from './LayoutHandler';
import { IWebRTCCall, IVertoCallOptions } from './interfaces';
import { Gateway } from '../messages/verto/Gateway';
import { ErrorResponse } from './ErrorResponse';
import { getGatewayState, randomInt } from '../util/helpers';
import { Ping } from '../messages/verto/Ping';
import { telemetryOf } from '../telemetry';
import {
  getActiveCallsRecoveryMarker,
  setActiveCallsRecoveryMarker,
  clearActiveCallsRecoveryMarker,
} from '../util/reconnect';

/**
 * @ignore Hide in docs output
 */

const RETRY_REGISTER_TIME = 5;
const RETRY_CONNECT_TIME = 5;
class VertoHandler {
  public nodeId: string;

  retriedConnect = 0;

  retriedRegister = 0;

  constructor(public session: BrowserSession) {}

  private _ack(id: number, method: string): void {
    const msg = new Result(id, method);
    if (this.nodeId) {
      msg.targetNodeId = this.nodeId;
    }
    this.session.execute(msg);
  }

  private reconnectDelay() {
    return randomInt(2, 6) * 1000;
  }

  /**
   * Sends the gatewayState poll (fire and forget); telemetry records it as a
   * gateway check. A failed poll is logged, not left as an unhandled rejection.
   */
  private _checkGateway(message: Gateway): void {
    const telemetry = telemetryOf(this.session);
    // Telemetry must never stop the poll itself.
    this._safeTelemetry(() =>
      telemetry?.gatewayCheckStarted(message.request?.id)
    );
    const sent = this.session.execute(message);
    if (sent && typeof sent.catch === 'function') {
      sent.catch((error: unknown) => {
        logger.warn('Gateway state check failed', error);
        this._safeTelemetry(() =>
          telemetry?.gatewayCheckFailed(message.request?.id, error)
        );
      });
    }
  }

  private _safeTelemetry(notify: () => void): void {
    try {
      notify();
    } catch (error) {
      logger.warn('Call report telemetry: gateway check hook failed', error);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handleMessage(msg: any) {
    const { session } = this;

    // Any inbound message proves the WebSocket is alive — reset keepalive timer
    // to prevent false "No ping/pong received" warnings when server pings and
    // client PONG responses drift out of sync with the 35s keepalive interval.
    // (Not setPingReceived(): its "Ping received" line is for real pings only.)
    session.markSocketAlive();

    const { id, method, params = {}, voice_sdk_id } = msg;

    if (Array.isArray(params?.reattached_sessions)) {
      telemetryOf(session)?.reattachedSessions(params.reattached_sessions);
    }

    const callID = params?.callID;
    const eventChannel = params?.eventChannel;
    const eventType = params?.eventType;

    const existingCall = session.calls[callID];
    const isPeerConnectionAlive = existingCall?.peer?.isConnectionHealthy();
    const activeCallsIDs = new Set(Object.keys(session.calls));

    // ── Reattach session handling ────────────────────────────────────────
    // When the server sends an empty reattached_sessions array while the SDK has active calls or
    // reattached_sessions array doesn't have at least one of active calls,
    // the session was not reattached after reconnection.
    // Clean up active calls locally (no BYE — the server
    // no longer knows about them) and emit a error.
    //
    // If reattached_sessions and active calls don't match any confitions above, recovery is driven entirely
    // by incoming Attach messages (which match by callID).
    if (Array.isArray(params?.reattached_sessions) && activeCallsIDs.size) {
      logger.debug(
        `Reattach: active call IDs before cleanup check: [${Array.from(activeCallsIDs).join(', ')}].`
      );

      const isReattachedEmpty = params.reattached_sessions.length === 0;
      const isReattachedHasSdkKnownCalls = params.reattached_sessions.some(
        (reattachedID: string) => activeCallsIDs.has(reattachedID)
      );

      if (isReattachedEmpty || !isReattachedHasSdkKnownCalls) {
        for (const callId of Object.keys(session.calls)) {
          const call = session.calls[callId];
          logger.debug(
            `Session not reattached — terminating active call ${callId} `
          );

          const error = createTelnyxError(SESSION_NOT_REATTACHED);
          telemetryOf(session)?.error('call', error, true, undefined, {
            callId,
          });
          trigger(
            SwEvent.Error,
            { error, callId, sessionId: session.sessionid },
            session.uuid
          );

          // Local cleanup only — do not send BYE because the server no longer has the session.
          void call.hangup({ initiator: 'sdk:session-not-reattached' }, false);
        }
      }
    }

    // ── Page-reload recovery marker check ────────────────────────────────
    // After a page reload the SDK starts with a fresh in-memory cache, so
    // the in-process reattach block above (gated on `activeCallsIDs.size`)
    // does not run. To still detect calls that were active before unload
    // but were not reattached by the server, compare the persisted recovery
    // markers (written by the Verto constructor's beforeunload listener
    // when `hangupOnBeforeUnload === false`) against the server's
    // `reattached_sessions` for the current session id.
    //
    // This block is notification-only: it does NOT recreate call objects and
    // does NOT hang up. The records represent calls from a prior page that
    // no longer have real Call instances here.
    //
    // `getActiveCallsRecoveryMarker()` is a **peek** (non-consuming) read —
    // the marker stays in storage so the Attach handler (which may arrive
    // after this `reattached_sessions` notification, or before it) can still
    // read per-call media elements. To preserve at-most-once notification
    // semantics, calls that have been notified as lost are removed from the
    // persisted marker and the remaining (reattached) calls are re-saved so
    // the Attach handler can restore their per-call elements. A duplicate
    // `reattached_sessions` event will see the drained marker and emit
    // nothing.
    if (Array.isArray(params?.reattached_sessions) && session.sessionid) {
      const saved = getActiveCallsRecoveryMarker();

      if (saved && saved.calls.length > 0) {
        if (saved.sessionId !== session.sessionid) {
          // Different session context — drop silently, do not notify. Clear
          // the stale marker so it cannot be re-consumed by a later event.
          logger.debug(
            `Recovery markers were saved for a different sessid (saved=${saved.sessionId}, current=${session.sessionid}) — ignoring all.`
          );
          clearActiveCallsRecoveryMarker();
        } else {
          const reattachedIds = new Set(params.reattached_sessions as string[]);
          // Calls that remain in the marker after this pass — reattached
          // calls are kept (the Attach handler reads them to restore per-call
          // media elements); notified (lost) calls are drained so a duplicate
          // event cannot re-notify.
          const remainingCalls: typeof saved.calls = [];

          for (const call of saved.calls) {
            // Defense-in-depth: `getActiveCallsRecoveryMarker` already filters
            // out malformed records, but guard the loop body so a single bad
            // record (or an unexpected throw mid-emit) can never break recovery
            // for the remaining records.
            try {
              // Only the narrow projection was persisted (`id` plus optional
              // `options.telnyxSessionId` / `options.telnyxCallControlId`), so
              // the correlation identifiers live nested under `call.options`.
              if (reattachedIds.has(call.id)) {
                // Call was reattached — keep in marker so the Attach handler
                // can restore per-call media elements. Do not notify.
                logger.debug(
                  `Recovery marker for call ${call.id} was reattached — keeping for Attach element restore.`
                );
                remainingCalls.push(call);
                continue;
              }

              // Call was not reattached for the same sessid — emit
              // SESSION_NOT_REATTACHED once. Do NOT hang up: there is no real
              // call object on this page. The call is NOT kept in
              // remainingCalls, so a duplicate event cannot re-notify.
              logger.info(
                `Recovery marker for call ${call.id} (sessid=${session.sessionid}) was not reattached — emitting SESSION_NOT_REATTACHED.`
              );
              const error = createTelnyxError(SESSION_NOT_REATTACHED);
              telemetryOf(session)?.error(
                'call',
                error,
                true,
                { after_page_reload: true },
                { callId: call.id }
              );
              trigger(
                SwEvent.Error,
                {
                  error,
                  callId: call.id,
                  sessionId: session.sessionid,
                  customHeaders: call.customHeaders,
                },
                session.uuid
              );
            } catch (err) {
              logger.debug(
                `Recovery marker for a saved call failed to process (callId=${call?.id}) — skipping: ${
                  err instanceof Error ? err.message : String(err)
                }`
              );
              // Keep the call in the marker on error so a later pass or the
              // Attach handler can still attempt recovery — do not drop it.
              remainingCalls.push(call);
            }
          }

          // Re-save the drained marker: only reattached calls remain. If
          // every call was notified (none reattached), the marker is cleared
          // (setActiveCallsRecoveryMarker clears on an empty array).
          setActiveCallsRecoveryMarker(
            remainingCalls,
            saved.sessionId,
            saved.storedAt
          );
        }
      }
    }

    if (eventType === 'channelPvtData') {
      return this._handlePvtEvent(params.pvtData);
    }

    const _buildCall = ({
      recoveredCallId,
      forceRelayCandidateForRecovery,
      mutedMicOnStart,
      remoteElement,
      localElement,
      wasHeldBeforeRecovery,
    }: {
      recoveredCallId?: string;
      forceRelayCandidateForRecovery?: boolean;
      mutedMicOnStart?: boolean;
      // Per-call media element to restore on attach-recovery (matched call or page-refresh marker).
      remoteElement?: IVertoCallOptions['remoteElement'];
      localElement?: IVertoCallOptions['localElement'];
      /** True when the original call was held at the moment of attach-recovery. */
      wasHeldBeforeRecovery?: boolean;
    } = {}) => {
      const callOptions: IVertoCallOptions = {
        audio: true,
        // So far, if SIP configuration supports video, then we will always get video section in SDP.
        // So we will determine is video call or not based on "video" client option .
        video: session.options.video,
        remoteSdp: params.sdp,
        destinationNumber: params.callee_id_number,
        remoteCallerName: params.caller_id_name,
        remoteCallerNumber: params.caller_id_number,
        callerName: params.callee_id_name,
        callerNumber: params.callee_id_number,
        attach: method === VertoMethod.Attach,
        mediaSettings: params.mediaSettings,
        debug: session.options.debug ?? false,
        debugOutput: session.options.debugOutput ?? 'socket',
        trickleIce: session.options.trickleIce ?? false,
        prefetchIceCandidates: session.options.prefetchIceCandidates ?? false,
        // An evaluated recovery value takes precedence over the session default.
        forceRelayCandidate:
          typeof forceRelayCandidateForRecovery === 'boolean'
            ? forceRelayCandidateForRecovery
            : (session.options.forceRelayCandidate ?? false),
        keepConnectionAliveOnSocketClose:
          session.options.keepConnectionAliveOnSocketClose ?? false,
        mutedMicOnStart: mutedMicOnStart ?? session.options.mutedMicOnStart,
      };

      if (callID) {
        callOptions.id = callID;
      }

      if (params.telnyx_call_control_id) {
        callOptions.telnyxCallControlId = params.telnyx_call_control_id;
      }

      if (params.telnyx_session_id) {
        callOptions.telnyxSessionId = params.telnyx_session_id;
      }

      if (params.telnyx_leg_id) {
        callOptions.telnyxLegId = params.telnyx_leg_id;
      }

      if (params.client_state) {
        callOptions.clientState = params.client_state;
      }

      if (
        params.dialogParams &&
        params.dialogParams.custom_headers &&
        params.dialogParams.custom_headers.length
      ) {
        callOptions.customHeaders = params.dialogParams.custom_headers;
      }

      if (recoveredCallId) {
        callOptions.recoveredCallId = recoveredCallId;
      }

      // Carry held intent onto the replacement call.
      if (wasHeldBeforeRecovery) {
        callOptions.wasHeldBeforeRecovery = wasHeldBeforeRecovery;
      }

      // Restore per-call media elements on attach-recovery (VSUP-121 review
      // round 3). Only set when explicitly provided so the call falls back to
      // the session-level default otherwise (backward compatible).
      if (remoteElement !== undefined) {
        callOptions.remoteElement = remoteElement;
      }
      if (localElement !== undefined) {
        callOptions.localElement = localElement;
      }

      performance.mark(callMarkName(callOptions.id, 'new-call-start'));
      const call = new Call(session, callOptions);
      call.nodeId = this.nodeId;
      return call;
    };

    const messageToCheckRegisterState = new Gateway(voice_sdk_id);
    const messagePing = new Ping(voice_sdk_id);

    switch (method) {
      case VertoMethod.Answer:
      case VertoMethod.Display:
      case VertoMethod.Candidate:
      case VertoMethod.Ringing:
      case VertoMethod.Bye:
      case VertoMethod.Media:
        if (!callID || !existingCall) {
          logger.error(`Received ${method} for non existing call:`, params);
          return;
        }
        existingCall.handleMessage(msg);
        this._ack(id, method);
        break;

      // used to keep websocket connection opened when SDK is in an idle state
      case VertoMethod.Ping: {
        this.session.setPingReceived();
        // Nothing awaits this reply. A reconnect settles it with
        // StaleRequestError, and execute() has already reported a
        // RequestTimeoutError to signaling health before rethrowing.
        this.session.execute(messagePing).catch((error) => {
          logger.debug('Ping reply was not acknowledged', error);
        });
        break;
      }
      case VertoMethod.Punt:
        if (
          session.options.keepConnectionAliveOnSocketClose &&
          isPeerConnectionAlive
        ) {
          logger.info(
            '[punt] Received PUNT from server. keepConnectionAliveOnSocketClose=true — disconnecting socket only, keeping calls alive.'
          );
          session.socketDisconnect();
          this._ack(id, method);
        } else {
          logger.info(
            '[punt] Received PUNT from server — calling serverDisconnect() to purge all calls without BYE.'
          );
          session.serverDisconnect();
        }
        break;
      case VertoMethod.Invite: {
        const call = _buildCall();
        call.direction = Direction.Inbound;
        call.playRingtone();
        call.setState(State.Ringing);

        // Emit warning if there are already active calls in this session.
        // Note: this could be a false positive if the client rejects the
        // inbound call — the warning fires at ring time, not at answer time.
        this.session.emitMultipleActiveCallsWarning(call.id);

        this._ack(id, method);
        break;
      }
      case VertoMethod.Attach: {
        const matchedCall = existingCall || null;

        if (Object.keys(session.calls).length === 0) {
          // SDK doesn't have any active calls in cache, so we will recover first arrived. Normal situation for this is page reload/refresh/close-open.
          logger.warn(
            `[${new Date().toISOString()}][${callID}] Attach: SDK doens't have any active call therefore we recover first arrived attach session ${callID}`
          );

          // Restore per-call media elements from the recovery marker
          // (VSUP-121 review round 3 — scenario 2: no calls in cache, page
          // reload). The marker is written before unload when
          // `hangupOnBeforeUnload === false` and only persists the serializable
          // string form of remoteElement/localElement (VSDK-316: DOM elements
          // and functions are not persisted).
          // `getActiveCallsRecoveryMarker()` is a **peek** (non-consuming) read
          // — the marker stays in storage so the `reattached_sessions`
          // handler (which may arrive before or after this Attach) and this
          // Attach handler can both read per-call media elements within the
          // same reconnect/page-load cycle. The `reattached_sessions` handler
          // drains only the calls it notifies as lost; reattached calls are
          // re-saved so they survive until this Attach reads them. A sessid
          // mismatch returns null here (the marker is for a different
          // session) and we fall back to the session-level default.
          let recoveredRemoteElement: string | undefined;
          let recoveredLocalElement: string | undefined;
          // Held intent from the page-reload recovery marker.
          let wasHeldBeforeUnload = false;
          let forceRelayCandidateForRecovery = false;
          const savedMarker = getActiveCallsRecoveryMarker();
          if (savedMarker && savedMarker.sessionId === session.sessionid) {
            // Guard against null/non-object marker records (peek contract).
            const savedCall = savedMarker.calls.find(
              (c) => c !== null && typeof c === 'object' && c.id === callID
            );
            if (savedCall) {
              recoveredRemoteElement = savedCall.remoteElement;
              recoveredLocalElement = savedCall.localElement;
              wasHeldBeforeUnload = savedCall.wasHeld === true;
              if (typeof savedCall.forceRelayCandidate === 'boolean') {
                forceRelayCandidateForRecovery = savedCall.forceRelayCandidate;
              }
              if (recoveredRemoteElement || recoveredLocalElement) {
                logger.info(
                  `[${callID}] Attach: restoring per-call media elements from recovery marker (remoteElement=${
                    recoveredRemoteElement ?? '<none>'
                  }, localElement=${recoveredLocalElement ?? '<none>'}).`
                );
              }
              if (typeof savedCall.forceRelayCandidate === 'boolean') {
                logger.info(
                  `[${callID}] Attach: restoring forceRelayCandidate=${savedCall.forceRelayCandidate} from recovery marker.`
                );
              }
            }
          }

          const call = _buildCall({
            recoveredCallId: callID,
            forceRelayCandidateForRecovery,
            remoteElement: recoveredRemoteElement,
            localElement: recoveredLocalElement,
            // Carry held intent onto the replacement call.
            wasHeldBeforeRecovery: wasHeldBeforeUnload,
          });
          call.answer();

          // Emit warning if there are other active calls (recovered calls are active calls too)
          this.session.emitMultipleActiveCallsWarning(call.id);

          this._ack(id, method);
          break;
        }

        if (matchedCall) {
          // ── We have matching call by callID — recover it
          const recoveredCallId = matchedCall.id;
          // Capture held state BEFORE hangup() destroys it.
          const wasHeldBeforeRecovery = matchedCall.state === 'held';

          const forceRelayCandidateForRecovery =
            matchedCall.shouldForceRelayCandidateForRecovery();
          if (forceRelayCandidateForRecovery) {
            logger.warn(
              `[${new Date().toISOString()}][${callID}] Attach: forcing relay candidate for recovery`
            );
          }

          logger.info(
            `[${new Date().toISOString()}][${callID}] Attach: recovering active call ${recoveredCallId}.`
          );
          void matchedCall.hangup(
            { isRecovering: true, initiator: 'sdk:attach-recovery' },
            false
          );

          const call = _buildCall({
            recoveredCallId,
            forceRelayCandidateForRecovery,
            mutedMicOnStart: matchedCall.isAudioMuted,
            // Carry forward per-call media elements.
            remoteElement: matchedCall.options.remoteElement,
            localElement: matchedCall.options.localElement,
            // Carry held intent captured BEFORE hangup().
            wasHeldBeforeRecovery: wasHeldBeforeRecovery,
          });
          call.answer();

          // Emit warning if there are other active calls (recovered calls are active calls too)
          this.session.emitMultipleActiveCallsWarning(call.id);

          this._ack(id, method);
          break;
        }

        logger.warn(
          `Attach: callID ${callID} does not match any active calls. `
        );

        trigger(
          SwEvent.Warning,
          {
            warning: createTelnyxWarning(UNKNOWN_REATTACHED_SESSION),
            callId: callID,
            params,
            sessionId: session.sessionid,
          },
          session.uuid
        );
        this._ack(id, method);
        break;
      }
      case VertoMethod.Event:
      case 'webrtc.event':
        if (!eventChannel) {
          logger.error('Verto received an unknown event:', params);
          return;
        }
        const protocol = session.relayProtocol;
        const firstValue = eventChannel.split('.')[0];
        if (session._existsSubscription(protocol, eventChannel)) {
          trigger(protocol, params, eventChannel);
        } else if (eventChannel === session.sessionid) {
          this._handleSessionEvent(params.eventData);
        } else if (session._existsSubscription(protocol, firstValue)) {
          trigger(protocol, params, firstValue);
        } else if (session.calls.hasOwnProperty(eventChannel)) {
          session.calls[eventChannel].handleMessage(msg);
        } else {
          trigger(SwEvent.Notification, params, session.uuid);
        }
        break;
      case VertoMethod.Info:
        params.type = NOTIFICATION_TYPE.generic;
        trigger(SwEvent.Notification, params, session.uuid);
        break;

      case VertoMethod.ClientReady:
        // We need to send a GatewayState to make sure that the user is registered
        // to avoid GATEWAY_DOWN when the user tries to make a new call
        this._checkGateway(messageToCheckRegisterState);
        break;

      case 'ai_conversation': {
        // Emit a dedicated event for AI conversation messages (e.g. function_call
        // items from ACA). Consumers no longer need to parse raw SocketMessage
        // events to handle these.
        trigger(
          SwEvent.AIConversationMessage,
          {
            method: 'ai_conversation',
            params,
            voice_sdk_id,
          },
          session.uuid
        );
        break;
      }

      default: {
        const gateWayState = getGatewayState(msg);

        if (gateWayState) {
          switch (gateWayState) {
            // If the user is REGED tell the client that it is ready to make calls
            case GatewayStateType.REGISTER:
            case GatewayStateType.REGED: {
              if (
                !this.isDuplicateGatewayState(gateWayState, [
                  GatewayStateType.REGED,
                  GatewayStateType.REGISTER,
                ])
              ) {
                this.session._triggerKeepAliveTimeoutCheck();
                this.retriedRegister = 0;

                // Only reset reconnect attempts on confirmed healthy
                // registration (REGED). REGISTER alone does not guarantee
                // the session is fully established — the socket could
                // still close before REGED, masking an unhealthy
                // reconnect loop if we reset too early.
                if (gateWayState === GatewayStateType.REGED) {
                  this.session.resetReconnectAttempts();
                }

                // Capture call_report_id for SDK call reporting
                const callReportId = msg?.result?.params?.call_report_id;
                if (callReportId) {
                  session.callReportId = callReportId;
                  logger.debug(
                    'Captured call_report_id from REGED:',
                    callReportId
                  );
                }

                const dc = msg?.result?.params?.dc;
                if (dc) {
                  session.dc = dc;
                }

                const region = msg?.result?.params?.region;
                if (region) {
                  session.region = region;
                }

                const sipDomain = msg?.result?.params?.sip_domain;
                if (typeof sipDomain === 'string' && sipDomain) {
                  session.sipDomain = sipDomain;
                }
                // Only a staging proxy sends the flag; a later REGED from a
                // production proxy (reconnect, region change) clears it.
                session.staging = msg?.result?.params?.staging === true;

                logger.info(
                  `Connected to Telnyx — region: ${session.region ?? 'unknown'}, dc: ${session.dc ?? 'unknown'}${session.staging ? ' (staging)' : ''}`
                );

                telemetryOf(session)?.clientReady(msg?.result?.params);
                params.type = NOTIFICATION_TYPE.vertoClientReady;
                session._registrationTimings?.finish(session.sessionid);
                trigger(SwEvent.Ready, params, session.uuid);
              }
              break;
            }

            /*
              If the server returns NOREG it can be that the server is registering the user,
              or it can mean that the user can not be registered for some reason, 
              to make sure the reason we try to check if the user is registered 3 times, 
              after that, we send a Telnyx.Error.
            */
            case GatewayStateType.UNREGED:
            case GatewayStateType.NOREG:
              this.retriedRegister += 1;

              if (this.retriedRegister === RETRY_REGISTER_TIME) {
                this.retriedRegister = 0;
                const originalError = new ErrorResponse(
                  `Fail to register the user, the server tried ${RETRY_REGISTER_TIME} times`,
                  'UNREGED|NOREG'
                );
                const telnyxError = createTelnyxError(
                  LOGIN_FAILED,
                  originalError
                );
                telemetryOf(session)?.error('gateway', telnyxError, false, {
                  gateway_state: gateWayState,
                  checks: RETRY_REGISTER_TIME,
                });
                trigger(
                  SwEvent.Error,
                  {
                    error: telnyxError,
                    sessionId: session.sessionid,
                  },
                  session.uuid
                );
                break;
              } else {
                const delayMs = this.reconnectDelay();
                session._registrationTimings?.mark(
                  'schedule gateway state retry',
                  {
                    state: gateWayState,
                    attempt: this.retriedRegister,
                    delayMs,
                  }
                );
                setTimeout(() => {
                  session._registrationTimings?.mark(
                    'gateway state retry timer fired'
                  );
                  this._checkGateway(messageToCheckRegisterState);
                }, delayMs);
                break;
              }
            case GatewayStateType.FAILED:
            case GatewayStateType.FAIL_WAIT:
            case GatewayStateType.TIMEOUT: {
              if (
                !this.isDuplicateGatewayState(gateWayState, [
                  GatewayStateType.FAILED,
                  GatewayStateType.FAIL_WAIT,
                  GatewayStateType.TIMEOUT,
                ])
              ) {
                // Emit gateway failure on first occurrence
                const gatewayError = createTelnyxError(
                  GATEWAY_FAILED,
                  new Error(`Gateway state: ${gateWayState}`)
                );
                telemetryOf(session)?.error('gateway', gatewayError, false, {
                  gateway_state: gateWayState,
                });
                trigger(
                  SwEvent.Error,
                  {
                    error: gatewayError,
                    sessionId: session.sessionid,
                  },
                  session.uuid
                );

                // Avoid sticky reconnect to the same b2bua-rtc target by
                // requesting a different instance on the next connect().
                session.options.skipLastVoiceSdkId = true;
                logger.debug(
                  `Set skipLastVoiceSdkId=true on session options to avoid sticky reconnect to same b2bua-rtc instance (sessionId=${session.sessionid})`
                );

                if (!this.session.hasAutoReconnect()) {
                  this.retriedConnect = 0;
                  const originalError = new ErrorResponse(
                    `Fail to connect the server, the server tried ${RETRY_CONNECT_TIME} times`,
                    'FAILED|FAIL_WAIT|TIMEOUT'
                  );
                  // Local-only teardown of active calls before declaring
                  // reconnection exhausted. The socket is already dead, so
                  // sending BYE would only generate noise (BYE_SEND_FAILED).
                  // (VSDK-318 Step 4.d)
                  this.session._terminateActiveCallsLocally(
                    'sdk:gateway-failed'
                  );
                  const telnyxError = createTelnyxError(
                    RECONNECTION_EXHAUSTED,
                    originalError
                  );
                  telemetryOf(session)?.error('gateway', telnyxError, true, {
                    gateway_state: gateWayState,
                    auto_reconnect: false,
                  });
                  trigger(
                    SwEvent.Error,
                    {
                      error: telnyxError,
                      sessionId: session.sessionid,
                    },
                    session.uuid
                  );
                  break;
                }

                this.retriedConnect += 1;
                if (this.retriedConnect === RETRY_CONNECT_TIME) {
                  this.retriedConnect = 0;
                  // Local-only teardown of active calls before declaring
                  // reconnection exhausted (see above). (VSDK-318 Step 4.d)
                  this.session._terminateActiveCallsLocally(
                    'sdk:gateway-retry-exhausted'
                  );
                  const telnyxError = createTelnyxError(
                    RECONNECTION_EXHAUSTED,
                    new Error('Connection Retry Failed')
                  );
                  telemetryOf(session)?.error('gateway', telnyxError, true, {
                    gateway_state: gateWayState,
                    retries: RETRY_CONNECT_TIME,
                  });
                  trigger(
                    SwEvent.Error,
                    {
                      error: telnyxError,
                      sessionId: session.sessionid,
                    },
                    session.uuid
                  );
                  break;
                } else {
                  const delayMs = this.reconnectDelay();
                  session._registrationTimings?.mark(
                    'schedule gateway reconnect',
                    {
                      state: gateWayState,
                      attempt: this.retriedConnect,
                      delayMs,
                    }
                  );
                  setTimeout(() => {
                    session._registrationTimings?.mark(
                      'gateway reconnect timer fired'
                    );
                    logger.debug(
                      `Reconnecting... Retry ${this.retriedConnect} of ${RETRY_CONNECT_TIME}`
                    );

                    if (this.session.options.keepConnectionAliveOnSocketClose) {
                      // Check if any call has a recoverable peer connection (signalingStateClosed === false)
                      const hasRecoverablePeer = Object.values(
                        session.calls
                      ).some(
                        (call) =>
                          call.peer?.instance && !call.signalingStateClosed
                      );

                      if (hasRecoverablePeer) {
                        logger.debug(
                          'Reconnecting by keeping the existing session due to keepConnectionAliveOnSocketClose option being set.'
                        );
                        this.session.socketDisconnect(); // This triggers SocketClose → onNetworkClose → connect()
                        return;
                      } else {
                        logger.debug(
                          'keepConnectionAliveOnSocketClose is set but all peer connections have signalingState closed, doing full reconnect'
                        );
                      }
                    }

                    this.session.disconnect().then(() => {
                      this.session.clearConnection();
                      this.session.connect();
                    });
                  }, delayMs);
                }
              }
              break;
            }
            default:
              logger.warn('GatewayState message unknown method:', msg);
              break;
          }
          break;
        }
        logger.debug('Verto message unknown method:', msg);
        break;
      }
    }
  }

  /**
   * Checks whether the previous gateway state matches any of the states in the
   * given bucket (e.g. [FAILED, FAIL_WAIT, TIMEOUT] or [REGED, REGISTER]).
   * Logs a debug message when a duplicate/overlapping state is detected so the
   * guard condition is visible in session/call reports.
   */
  private isDuplicateGatewayState(
    currentState: GatewayStateType,
    states: GatewayStateType[]
  ): boolean {
    const { previousGatewayState } = this.session.connection;
    const isDuplicate = states.includes(
      previousGatewayState as GatewayStateType
    );

    if (isDuplicate) {
      logger.debug(
        `Gateway state '${currentState}' received but previous state was '${previousGatewayState}' — ` +
          `guard condition met, skipping re-emission (sessionId=${this.session.sessionid})`
      );
    }

    return isDuplicate;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private _retrieveCallId(packet: any, laChannel: string) {
    const callIds = Object.keys(this.session.calls);
    if (packet.action === 'bootObj') {
      const me = packet.data.find((pr: [string, []]) =>
        callIds.includes(pr[0])
      );
      if (me instanceof Array) {
        return me[0];
      }
    } else {
      return callIds.find((id: string) =>
        this.session.calls[id].channels.includes(laChannel)
      );
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async _handlePvtEvent(pvtData: any) {
    const { session } = this;
    const protocol = session.relayProtocol;
    const {
      action,
      laChannel,
      laName,
      chatChannel,
      infoChannel,
      modChannel,
      conferenceMemberID,
      role,
      callID,
    } = pvtData;
    switch (action) {
      case 'conference-liveArray-join': {
        const _liveArrayBootstrap = () => {
          session.vertoBroadcast({
            nodeId: this.nodeId,
            channel: laChannel,
            data: {
              liveArray: {
                command: 'bootstrap',
                context: laChannel,
                name: laName,
              },
            },
          });
        };
        const tmp = {
          nodeId: this.nodeId,
          channels: [laChannel],
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          handler: ({ data: packet }: any) => {
            const id = callID || this._retrieveCallId(packet, laChannel);
            if (id && session.calls.hasOwnProperty(id)) {
              const call = session.calls[id];
              call._addChannel(laChannel);
              call.extension = laName;
              call.handleConferenceUpdate(packet, pvtData).then((error) => {
                if (error === 'INVALID_PACKET') {
                  _liveArrayBootstrap();
                }
              });
            }
          },
        };
        const result = await session.vertoSubscribe(tmp).catch((error) => {
          logger.error('liveArray subscription error:', error);
          const telnyxError = createTelnyxError(SUBSCRIBE_FAILED, error);
          telemetryOf(session)?.error('call', telnyxError, false, {
            action: 'liveArray subscribe',
          });
          trigger(
            SwEvent.Error,
            { error: telnyxError, sessionId: session.sessionid },
            session.uuid
          );
        });
        if (checkSubscribeResponse(result, laChannel)) {
          _liveArrayBootstrap();
        }
        break;
      }
      case 'conference-liveArray-part': {
        // trigger Notification at a Call or Session level.
        // deregister Notification callback at the Call level.
        // Cleanup subscriptions for all channels
        let call: IWebRTCCall = null;
        if (laChannel && session._existsSubscription(protocol, laChannel)) {
          const { callId = null } = session.subscriptions[protocol][laChannel];
          call = session.calls[callId] || null;
          if (callId !== null) {
            const notification = {
              type: NOTIFICATION_TYPE.conferenceUpdate,
              action: ConferenceAction.Leave,
              conferenceName: laName,
              participantId: Number(conferenceMemberID),
              role,
            };
            if (!trigger(SwEvent.Notification, notification, callId, false)) {
              trigger(SwEvent.Notification, notification, session.uuid);
            }
            if (call === null) {
              deRegister(SwEvent.Notification, null, callId);
            }
          }
        }
        const channels = [laChannel, chatChannel, infoChannel, modChannel];
        session
          .vertoUnsubscribe({ nodeId: this.nodeId, channels })
          .then(({ unsubscribedChannels = [] }) => {
            if (call) {
              call.channels = call.channels.filter(
                (c) => !unsubscribedChannels.includes(c)
              );
            }
          })
          .catch((error) => {
            logger.error('liveArray unsubscribe error:', error);
          });
        break;
      }
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private _handleSessionEvent(eventData: any) {
    switch (eventData.contentType) {
      case 'layout-info':
      case 'layer-info':
        MCULayoutEventHandler(this.session, eventData);
        break;
      case 'logo-info': {
        const notification = {
          type: NOTIFICATION_TYPE.conferenceUpdate,
          action: ConferenceAction.LogoInfo,
          logo: eventData.logoURL,
        };
        trigger(SwEvent.Notification, notification, this.session.uuid);
        break;
      }
    }
  }
}

export default VertoHandler;
