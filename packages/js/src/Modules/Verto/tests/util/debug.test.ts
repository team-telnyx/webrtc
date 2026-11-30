import TelnyxRTC from '../../../../TelnyxRTC';
import BrowserSession from '../../BrowserSession';
import { trigger } from '../../services/Handler';
import { SwEvent } from '../../util/constants';
import {
  ConnectionStateDetails,
  createWebRTCStatsReporter,
  IceCandidateErrorDetails,
} from '../../util/debug';
import logger, { setConsoleLoggerMinLevel } from '../../util/logger';

const mockStats = {
  on: jest.fn(),
  addConnection: jest.fn(),
  getTimeline: jest.fn(),
  removeAllPeers: jest.fn(),
  destroy: jest.fn(),
};

jest.mock('@peermetrics/webrtc-stats', () => ({
  WebRTCStats: jest.fn(() => mockStats),
}));

jest.mock('../../services/Handler', () => ({
  ...jest.requireActual<object>('../../services/Handler'),
  trigger: jest.fn(),
}));

const statsSample = {
  event: 'stats',
  tag: 'stats',
  data: {
    audio: {
      inbound: [{ packetsReceived: 500, packetsLost: 0 }],
      outbound: [{ packetsSent: 500 }],
    },
    remote: {
      audio: {
        inbound: [{ jitter: 0.01, roundTripTime: 0.05 }],
        outbound: [{}],
      },
    },
  },
};

const connectionStateDetails: ConnectionStateDetails = {
  connectionState: 'failed',
  previousConnectionState: 'connected',
  iceConnectionState: 'failed',
  iceGatheringState: 'complete',
  signalingState: 'stable',
};

const iceCandidateErrorDetails: IceCandidateErrorDetails = {
  errorCode: 701,
  errorText: 'STUN host lookup failed',
  url: 'stun:stun.telnyx.com:3478',
  address: null,
  port: null,
  connectionState: 'new',
  iceConnectionState: 'new',
  iceGatheringState: 'gathering',
  signalingState: 'have-local-offer',
};

describe('createWebRTCStatsReporter', () => {
  const timeline = [statsSample];
  let session: BrowserSession & { execute: jest.Mock };

  const emitTimeline = (message: unknown) => {
    const [, listener] = mockStats.on.mock.calls.find(
      ([event]) => event === 'timeline'
    );
    listener(message);
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockStats.addConnection.mockResolvedValue(undefined);
    mockStats.getTimeline.mockReturnValue(timeline);
    session = {
      uuid: 'session-uuid',
      execute: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserSession & { execute: jest.Mock };
  });

  it('sends nothing over the socket for the whole call', async () => {
    const reporter = createWebRTCStatsReporter(session, 'call-id');

    await reporter.start({} as RTCPeerConnection, 'peer-id', 'connection-id');
    emitTimeline(statsSample);
    emitTimeline({ event: 'onconnectionstatechange', tag: 'connection' });
    reporter.reportConnectionStateChange(connectionStateDetails);
    reporter.reportIceCandidateError(iceCandidateErrorDetails);
    await reporter.stop('console');

    expect(session.execute).not.toHaveBeenCalled();
  });

  it('emits telnyx.stats.frame for each stats sample', async () => {
    const reporter = createWebRTCStatsReporter(session, 'call-id');
    await reporter.start({} as RTCPeerConnection, 'peer-id', 'connection-id');

    emitTimeline(statsSample);
    emitTimeline({ event: 'onconnectionstatechange', tag: 'connection' });

    expect(trigger).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveBeenCalledWith(
      SwEvent.StatsFrame,
      expect.objectContaining({ jitter: 0.01, rtt: 0.05 }),
      'session-uuid'
    );
  });

  it('emits telnyx.stats.report with the timeline and releases the stats collector when stopped', async () => {
    const reporter = createWebRTCStatsReporter(session, 'call-id');
    await reporter.start({} as RTCPeerConnection, 'peer-id', 'connection-id');
    expect(reporter.isRunning).toBe(true);

    await reporter.stop('console');

    expect(trigger).toHaveBeenCalledWith(
      SwEvent.StatsReport,
      timeline,
      'session-uuid'
    );
    expect(mockStats.removeAllPeers).toHaveBeenCalled();
    expect(mockStats.destroy).toHaveBeenCalled();
    expect(reporter.isRunning).toBe(false);
  });

  describe('when debugOutput is file', () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    let downloads: string[];

    beforeEach(() => {
      downloads = [];
      URL.createObjectURL = jest.fn(() => 'blob:stats');
      URL.revokeObjectURL = jest.fn();
      jest
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(function (this: HTMLAnchorElement) {
          downloads.push(this.download);
        });
    });

    afterEach(() => {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
      jest.restoreAllMocks();
    });

    it('downloads the timeline as a JSON file', async () => {
      const reporter = createWebRTCStatsReporter(session, 'call-id');
      await reporter.start({} as RTCPeerConnection, 'peer-id', 'connection-id');

      await reporter.stop('file');

      expect(downloads).toHaveLength(1);
      expect(downloads[0]).toMatch(/^webrtc-stats-.+\.json$/);
      expect(session.execute).not.toHaveBeenCalled();
    });
  });

  it('writes connection-state and ICE candidate error details to the debug log', () => {
    const debug = jest
      .spyOn(logger, 'debug')
      .mockImplementation(() => undefined);
    const reporter = createWebRTCStatsReporter(session, 'call-id');

    reporter.reportConnectionStateChange(connectionStateDetails);
    reporter.reportIceCandidateError(iceCandidateErrorDetails);

    expect(debug).toHaveBeenCalledWith(
      '[call-id] Connection state details:',
      connectionStateDetails
    );
    expect(debug).toHaveBeenCalledWith(
      '[call-id] ICE candidate error details:',
      iceCandidateErrorDetails
    );
    debug.mockRestore();
  });
});

describe('debug client option', () => {
  let consoleLog: jest.SpyInstance;

  // loglevel prints debug lines through console.log and binds it when the
  // level is set, so set the level again after the spy is in place.
  beforeEach(() => {
    consoleLog = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    logger.setLevel('debug', false);
  });

  afterEach(() => {
    consoleLog.mockRestore();
    logger.setLevel('debug', false);
    setConsoleLoggerMinLevel('info');
  });

  const printed = (message: string) =>
    consoleLog.mock.calls.some((args) => args.includes(message));

  it('prints debug logs to the console when debug is true', () => {
    new TelnyxRTC({ login: 'login', password: 'password', debug: true });

    logger.debug('debug line');

    expect(printed('debug line')).toBe(true);
  });

  it('keeps debug logs out of the console when debug is false', () => {
    new TelnyxRTC({ login: 'login', password: 'password' });

    logger.debug('debug line');

    expect(printed('debug line')).toBe(false);
  });

  it('prints a debug call to console.log and sends nothing over the socket', async () => {
    jest.clearAllMocks();
    mockStats.addConnection.mockResolvedValue(undefined);
    mockStats.getTimeline.mockReturnValue([statsSample]);
    const client = new TelnyxRTC({
      login: 'login',
      password: 'password',
      debug: true,
    });
    const send = jest.fn().mockResolvedValue({});
    // Stand-in for an open socket, so a session.execute() would reach send().
    client.connection = {
      connected: true,
      send,
    } as unknown as typeof client.connection;
    const reporter = createWebRTCStatsReporter(client, 'call-id');

    await reporter.start({} as RTCPeerConnection, 'peer-id', 'connection-id');
    const [, listener] = mockStats.on.mock.calls.find(
      ([event]) => event === 'timeline'
    );
    listener(statsSample);
    reporter.reportConnectionStateChange(connectionStateDetails);
    reporter.reportIceCandidateError(iceCandidateErrorDetails);
    await reporter.stop('console');

    expect(send).not.toHaveBeenCalled();
    expect(printed('[call-id] Connection state details:')).toBe(true);
    expect(printed('[call-id] ICE candidate error details:')).toBe(true);
  });
});
