import { Login, Invite, Answer, Bye, Modify, Info } from '../messages/Verto';
import {
  DebugReportDataMessage,
  DebugReportStartMessage,
  DebugReportStopMessage,
} from '../messages/WebRTCStats';
import { Ping } from '../messages/verto/Ping';
import { AnonymousLogin } from '../messages/verto/AnonymousLogin';
import { version } from '../../../../package.json';

const userAgent = JSON.stringify({
  data: 'mock user agent',
  sdkVersion: version,
});

describe('Messages', function () {
  beforeAll(() => {
    // Mocking the user agent for consistency
    Object.defineProperty(window, 'navigator', {
      value: { userAgent: 'mock user agent' },
    });
  });
  describe('Verto', function () {
    describe('Login', function () {
      it('should match struct', function () {
        const message = new Login(
          'login',
          'password',
          'dskbksdjbfkjsdf234y67234kjrwe98',
          null!,
          {},
          false
        ).request;
        const res = JSON.parse(
          `{"jsonrpc":"2.0","id":"${message.id}","method":"login","params":{"User-Agent": ${userAgent},"login":"login","passwd":"password", "reconnection": false,"login_token": "dskbksdjbfkjsdf234y67234kjrwe98","loginParams":{"early_sdp_answer":false},"userVariables":{}}}`
        );
        expect(message).toEqual(res);
      });

      it('should match struct with sessid', function () {
        const message = new Login(
          'login',
          'password',
          'dskbksdjbfkjsdf234y67234kjrwe98',
          '123456789',
          {},
          false
        ).request;
        const res = JSON.parse(
          `{"jsonrpc":"2.0","id":"${message.id}","method":"login","params":{"User-Agent": ${userAgent},"login":"login","passwd":"password","reconnection": false, "login_token": "dskbksdjbfkjsdf234y67234kjrwe98","sessid":"123456789","loginParams":{"early_sdp_answer":false},"userVariables":{}}}`
        );
        expect(message).toEqual(res);
      });

      it('Should pass User-Agent to the backend', () => {
        const req = new Login(
          'login',
          'password',
          'token',
          'session',
          {},
          false
        ).request;
        expect(req).toEqual(
          expect.objectContaining({
            params: expect.objectContaining({
              'User-Agent': expect.anything(),
            }),
          })
        );
      });

      it('serializes early_sdp_answer only under loginParams', () => {
        const { params } = new Login(
          'login',
          'password',
          'token',
          'session',
          { custom_key: 'custom-value' },
          false,
          true
        ).request;

        expect(params.loginParams).toEqual({ early_sdp_answer: true });
        expect(params).not.toHaveProperty('early_sdp_answer');
        expect(params.userVariables).not.toHaveProperty('early_sdp_answer');
      });

      it('sends telemetry_enabled with sdk_instance_id, and neither without telemetry', () => {
        const login = (...telemetry: [string?, boolean?]) =>
          new Login(
            'login',
            'password',
            'token',
            'session',
            {},
            false,
            false,
            ...telemetry
          ).request.params;

        expect(login('instance-1', true)).toEqual(
          expect.objectContaining({
            sdk_instance_id: 'instance-1',
            telemetry_enabled: true,
          })
        );
        expect(login('instance-1', false).telemetry_enabled).toBe(false);
        expect(login('instance-1').telemetry_enabled).toBe(false);
        expect(login()).not.toHaveProperty('sdk_instance_id');
        expect(login()).not.toHaveProperty('telemetry_enabled');
      });
    });

    describe('AnonymousLogin', function () {
      const target = { target_id: 'target', target_type: 'ai_assistant' };

      it('sends telemetry_enabled with sdk_instance_id, and neither without telemetry', () => {
        const login = (telemetry: {
          sdkInstanceId?: string;
          telemetryEnabled?: boolean;
        }) => new AnonymousLogin({ ...target, ...telemetry }).request.params;

        expect(
          login({ sdkInstanceId: 'instance-1', telemetryEnabled: true })
        ).toEqual(
          expect.objectContaining({
            sdk_instance_id: 'instance-1',
            telemetry_enabled: true,
          })
        );
        expect(login({ sdkInstanceId: 'instance-1' }).telemetry_enabled).toBe(
          false
        );
        expect(login({ telemetryEnabled: true })).not.toHaveProperty(
          'telemetry_enabled'
        );
      });
    });

    describe('Invite', function () {
      it('should match struct', function () {
        const message = new Invite({
          sessid: '123456789',
          sdp: '<SDP>',
          dialogParams: { remoteSdp: '<SDP>', callerId: 'test' },
        }).request;
        const res = JSON.parse(
          `{"jsonrpc":"2.0","id":"${message.id}","method":"telnyx_rtc.invite","params":{"sessid":"123456789","sdp":"<SDP>","dialogParams":{"callerId":"test"}}}`
        );
        expect(message).toEqual(res);
      });

      it('should send linkTo as link_to and omit it when unset', function () {
        const withLink = new Invite({
          sessid: '123456789',
          sdp: '<SDP>',
          dialogParams: { callerId: 'test', linkTo: 'v3:abc' },
        }).request;
        expect(withLink.params.dialogParams).toEqual({
          callerId: 'test',
          link_to: 'v3:abc',
        });

        const withoutLink = new Invite({
          sessid: '123456789',
          sdp: '<SDP>',
          dialogParams: { callerId: 'test' },
        }).request;
        expect(withoutLink.params.dialogParams).not.toHaveProperty('link_to');
        expect(withoutLink.params.dialogParams).not.toHaveProperty('linkTo');
      });
    });

    describe('Answer', function () {
      it('should match struct', function () {
        const message = new Answer({
          sessid: '123456789',
          sdp: '<SDP>',
          dialogParams: { remoteSdp: '<SDP>', callerId: 'test' },
        }).request;
        const res = JSON.parse(
          `{"jsonrpc":"2.0","id":"${message.id}","method":"telnyx_rtc.answer","params":{"sessid":"123456789","sdp":"<SDP>","dialogParams":{"callerId":"test"}}}`
        );
        expect(message).toEqual(res);
      });
    });

    describe('Bye', function () {
      it('should match struct', function () {
        const message = new Bye({
          sessid: '123456789',
          dialogParams: { remoteSdp: '<SDP>', callerId: 'test' },
        }).request;
        const res = JSON.parse(
          `{"jsonrpc":"2.0","id":"${message.id}","method":"telnyx_rtc.bye","params":{"sessid":"123456789","dialogParams":{"callerId":"test"}}}`
        );
        expect(message).toEqual(res);
      });
    });

    describe('Modify', function () {
      it('should match struct', function () {
        const message = new Modify({
          sessid: '123456789',
          action: 'hold',
          dialogParams: { remoteSdp: '<SDP>', callerId: 'test' },
        }).request;
        const res = JSON.parse(
          `{"jsonrpc":"2.0","id":"${message.id}","method":"telnyx_rtc.modify","params":{"sessid":"123456789","action":"hold","dialogParams":{"callerId":"test"}}}`
        );
        expect(message).toEqual(res);
      });
    });

    describe('Info', function () {
      it('should match struct', function () {
        const message = new Info({
          sessid: '123456789',
          dtmf: '0',
          dialogParams: { remoteSdp: '<SDP>', callerId: 'test' },
        }).request;
        const res = JSON.parse(
          `{"jsonrpc":"2.0","id":"${message.id}","method":"telnyx_rtc.info","params":{"sessid":"123456789","dtmf":"0","dialogParams":{"callerId":"test"}}}`
        );
        expect(message).toEqual(res);
      });
    });

    describe('Ping', function () {
      it('should match struct', function () {
        const message = new Ping().request;
        const res = JSON.parse(
          `{"jsonrpc":"2.0","id":"${message.id}","method":"telnyx_rtc.ping","params":{}}`
        );
        expect(message).toEqual(res);
      });
    });

    describe('WebRTCStats', function () {
      it('should include call_id on debug_report_start', function () {
        const message = new DebugReportStartMessage(
          'debug-report-id',
          'call-id'
        ).request;

        expect(message).toEqual({
          jsonrpc: '2.0',
          id: message.id,
          type: 'debug_report_start',
          debug_report_id: 'debug-report-id',
          debug_report_version: 1,
          call_id: 'call-id',
        });
      });

      it('should include call_id on debug_report_stop', function () {
        const message = new DebugReportStopMessage('debug-report-id', 'call-id')
          .request;

        expect(message).toEqual({
          jsonrpc: '2.0',
          id: message.id,
          type: 'debug_report_stop',
          debug_report_id: 'debug-report-id',
          debug_report_version: 1,
          call_id: 'call-id',
        });
      });

      it('should include call_id on debug_report_data', function () {
        const debugReportData = { event: 'stats' };
        const message = new DebugReportDataMessage(
          'debug-report-id',
          'call-id',
          debugReportData
        ).request;

        expect(message).toEqual({
          jsonrpc: '2.0',
          id: message.id,
          type: 'debug_report_data',
          debug_report_id: 'debug-report-id',
          debug_report_version: 1,
          call_id: 'call-id',
          debug_report_data: debugReportData,
        });
      });
    });
  });
});
