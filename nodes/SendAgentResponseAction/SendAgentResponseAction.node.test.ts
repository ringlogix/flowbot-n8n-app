import { SendAgentResponseAction } from './SendAgentResponseAction.node';
import { FlowbotClient } from '../../shared/FlowbotClient';

jest.mock('../../shared/FlowbotClient');
const MockedFlowbotClient = FlowbotClient as jest.MockedClass<typeof FlowbotClient>;

const mockNode = {
  name: 'SendAgentResponseAction',
  type: 'sendAgentResponse',
  typeVersion: 1,
  position: [0, 0] as [number, number],
  parameters: {},
};

function buildExecuteCtx(opts: {
  items?: { json: Record<string, unknown> }[];
  params?: Record<string, unknown>;
} = {}) {
  const items = (opts.items ?? [{ json: {} }]);
  const params = opts.params ?? {};
  return {
    getInputData: jest.fn().mockReturnValue(items),
    getNodeParameter: jest.fn().mockImplementation((name: string, _i: number) => params[name]),
    getCredentials: jest.fn().mockResolvedValue({ apiKey: 'test-key' }),
    getNode: jest.fn().mockReturnValue(mockNode),
    prepareOutputData: jest.fn().mockImplementation((data: unknown[]) =>
      Promise.resolve([data]),
    ),
    helpers: { httpRequest: jest.fn() },
  };
}

describe('SendAgentResponseAction', () => {
  let node: SendAgentResponseAction;

  beforeEach(() => {
    jest.clearAllMocks();
    node = new SendAgentResponseAction();
  });

  it('throws NodeOperationError when call_id is empty', async () => {
    const ctx = buildExecuteCtx({ params: { call_id: '', message: 'hello' } });
    await expect(node.execute.call(ctx as any)).rejects.toThrow('Missing call_id');
  });

  it('calls /send_agent_response with correct body', async () => {
    const mockRequest = jest.fn().mockResolvedValue({ status: 'ok' });
    MockedFlowbotClient.mockImplementation(() => ({ request: mockRequest } as any));

    const ctx = buildExecuteCtx({ params: { call_id: 'call-abc', message: 'Done!' } });
    await node.execute.call(ctx as any);

    expect(mockRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/send_agent_response',
        method: 'POST',
        body: { message: 'Done!', call_id: 'call-abc' },
      }),
    );
  });

  it('returns output with success, message, call_id, and response fields', async () => {
    MockedFlowbotClient.mockImplementation(() => ({
      request: jest.fn().mockResolvedValue({ status: 'ok' }),
    } as any));

    const ctx = buildExecuteCtx({ params: { call_id: 'call-abc', message: 'Done!' } });
    const result = await node.execute.call(ctx as any);

    expect(result[0][0].json).toMatchObject({
      success: true,
      message: 'Done!',
      call_id: 'call-abc',
      response: { status: 'ok' },
    });
  });

  it('sets pairedItem on each output item', async () => {
    MockedFlowbotClient.mockImplementation(() => ({
      request: jest.fn().mockResolvedValue({}),
    } as any));

    const ctx = buildExecuteCtx({ params: { call_id: 'call-1', message: 'hi' } });
    const result = await node.execute.call(ctx as any);

    expect(result[0][0].pairedItem).toBe(0);
  });

  it('processes multiple input items independently', async () => {
    MockedFlowbotClient.mockImplementation(() => ({
      request: jest.fn().mockResolvedValue({}),
    } as any));

    const ctx = buildExecuteCtx({ items: [{ json: {} }, { json: {} }] });
    ctx.getNodeParameter.mockImplementation((name: string, i: number) => {
      if (name === 'call_id') return `call-${i}`;
      if (name === 'message') return `msg-${i}`;
    });

    const result = await node.execute.call(ctx as any);

    expect(result[0]).toHaveLength(2);
    expect(result[0][0].json.call_id).toBe('call-0');
    expect(result[0][0].json.message).toBe('msg-0');
    expect(result[0][0].pairedItem).toBe(0);
    expect(result[0][1].json.call_id).toBe('call-1');
    expect(result[0][1].json.message).toBe('msg-1');
    expect(result[0][1].pairedItem).toBe(1);
  });

  it('propagates errors from the FlowbotClient', async () => {
    MockedFlowbotClient.mockImplementation(() => ({
      request: jest.fn().mockRejectedValue(new Error('API down')),
    } as any));

    const ctx = buildExecuteCtx({ params: { call_id: 'call-1', message: 'hi' } });
    await expect(node.execute.call(ctx as any)).rejects.toThrow('API down');
  });
});
