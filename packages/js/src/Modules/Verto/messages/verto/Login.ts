import BaseRequest from './BaseRequest';
import pkg from '../../../../../package.json';

class Login extends BaseRequest {
  method: string = 'login';

  constructor(
    login: string,
    passwd: string,
    login_token: string,
    sessionid: string,
    userVariables: Record<string, any> = {},
    reconnection: boolean,
    earlySdpAnswer: boolean = false,
    /**
     * Call Report V2: the ID of this SDK instance (one per `new TelnyxRTC()`,
     * a UUID kept across reconnects). Every telemetry record of the instance
     * carries it, and VSP puts it on its `vsp_session` record so both join.
     * Sent only while telemetry is on.
     */
    sdkInstanceId?: string,
    /** Call Report V2: whether this instance sends telemetry; VSP sends `vsp_session` only when true. */
    telemetryEnabled: boolean = false
  ) {
    super();

    const params: any = {
      login,
      passwd,
      login_token,
      userVariables,
      reconnection,
      loginParams: { early_sdp_answer: earlySdpAnswer },
      'User-Agent': {
        sdkVersion: pkg.version,
        data: navigator.userAgent,
      },
    };
    if (sessionid) {
      params.sessid = sessionid;
    }
    // Call Report V2: joins VSP's vsp_session record to this SDK
    // instance; the VSP sends that record only when telemetry_enabled is true.
    if (sdkInstanceId) {
      params.sdk_instance_id = sdkInstanceId;
      params.telemetry_enabled = telemetryEnabled;
    }
    this.buildRequest({ method: this.method, params });
  }
}

export { Login };
