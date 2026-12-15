import Verto from '../..';
import Call from '../../webrtc/Call';
import { PeerType, VertoMethod } from '../../webrtc/constants';

Object.defineProperty(global, 'performance', {
  writable: true,
  value: {
    mark: jest.fn(),
    measure: jest.fn().mockReturnValue({ duration: 0 }),
    clearMarks: jest.fn(),
    clearMeasures: jest.fn(),
    getEntriesByName: jest.fn().mockReturnValue([]),
    getEntriesByType: jest.fn().mockReturnValue([]),
    now: jest.fn().mockReturnValue(0),
  },
});

const sdp = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n';

type Internals = {
  _onIceSdp: (data: RTCSessionDescriptionInit) => void;
};

async function sentDestination(opts: {
  staging: boolean;
  sipDomain: string | null;
  destinationNumber: string;
  type?: PeerType;
  attach?: boolean;
}): Promise<{ method: string; destination: string; call: Call }> {
  const session = new Verto({
    host: 'example.fs.telnyx',
    login: 'login',
    passwd: 'passwd',
  });
  session.sessionid = 'test-session';
  session.staging = opts.staging;
  session.sipDomain = opts.sipDomain;
  const execute = jest
    .spyOn(session, 'execute')
    .mockResolvedValue({ node_id: null });
  jest.spyOn(session, 'startSignalingHealthMonitor').mockImplementation();
  const call = new Call(session, {
    destinationNumber: opts.destinationNumber,
    attach: opts.attach,
  });
  (call as unknown as Internals)._onIceSdp({
    type: opts.type ?? PeerType.Offer,
    sdp,
  });
  await new Promise((resolve) => setImmediate(resolve));
  expect(execute).toHaveBeenCalledTimes(1);
  const request = JSON.parse(JSON.stringify(execute.mock.calls[0][0].request));
  return {
    method: request.method,
    destination: request.params.dialogParams.destination_number,
    call,
  };
}

describe('outbound destination on a staging session', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['x3599', 'sip:x3599@sipstaging.example.com'],
    ['+15550100', 'sip:+15550100@sipstaging.example.com'],
    ['sip:x3599', 'sip:x3599@sipstaging.example.com'],
  ])('sends %s as %s', async (dialled, expected) => {
    const { method, destination, call } = await sentDestination({
      staging: true,
      sipDomain: 'sipstaging.example.com',
      destinationNumber: dialled,
    });
    try {
      expect(method).toBe(VertoMethod.Invite);
      expect(destination).toBe(expected);
      // The app-facing options keep the dialled value.
      expect(call.options.destinationNumber).toBe(dialled);
      expect(call.options.remoteCallerNumber).toBe(dialled);
    } finally {
      await call.hangup({}, false);
    }
  });

  it('leaves a destination that already names a host alone', async () => {
    const { destination, call } = await sentDestination({
      staging: true,
      sipDomain: 'sipstaging.example.com',
      destinationNumber: 'sip:agent@sip.example.com',
    });
    try {
      expect(destination).toBe('sip:agent@sip.example.com');
    } finally {
      await call.hangup({}, false);
    }
  });

  it.each([
    ['not staging', { staging: false, sipDomain: 'sip.example.com' }],
    ['staging without a SIP domain', { staging: true, sipDomain: null }],
  ])('sends the destination as dialled when %s', async (_name, session) => {
    const { destination, call } = await sentDestination({
      ...session,
      destinationNumber: 'x3599',
    });
    try {
      expect(destination).toBe('x3599');
    } finally {
      await call.hangup({}, false);
    }
  });

  it('rewrites the destination on an attach, which this client starts too', async () => {
    const { method, destination, call } = await sentDestination({
      staging: true,
      sipDomain: 'sipstaging.example.com',
      destinationNumber: 'x3599',
      type: PeerType.Answer,
      attach: true,
    });
    try {
      expect(method).toBe(VertoMethod.Attach);
      expect(destination).toBe('sip:x3599@sipstaging.example.com');
    } finally {
      await call.hangup({}, false);
    }
  });

  it('does not touch the destination on the answer to an inbound call', async () => {
    const { method, destination, call } = await sentDestination({
      staging: true,
      sipDomain: 'sipstaging.example.com',
      destinationNumber: 'x3599',
      type: PeerType.Answer,
    });
    try {
      expect(method).toBe(VertoMethod.Answer);
      expect(destination).toBe('x3599');
    } finally {
      await call.hangup({}, false);
    }
  });
});
