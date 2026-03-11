import { UpdateTicketTrigger } from './UpdateTicketTrigger.node';
import { FlowbotClient } from '../../shared/FlowbotClient';

jest.mock('../../shared/FlowbotClient');
const MockedFlowbotClient = FlowbotClient as jest.MockedClass<typeof FlowbotClient>;

const mockNode = {
  name: 'UpdateTicketTrigger',
  type: 'updateTicketTrigger',
  typeVersion: 1,
  position: [0, 0] as [number, number],
  parameters: {},
};

function buildWebhookCtx(opts: {
  headers?: Record<string, string>;
  body?: Record<string, unknown>;
  staticData?: Record<string, unknown>;
} = {}) {
  const staticData = opts.staticData ?? {};
  return {
    getHeaderData: jest.fn().mockReturnValue(opts.headers ?? {}),
    getBodyData: jest.fn().mockReturnValue(opts.body ?? { ticket: 'data' }),
    getWorkflowStaticData: jest.fn().mockReturnValue(staticData),
    getCredentials: jest.fn().mockResolvedValue({ apiKey: 'test-key' }),
    getNode: jest.fn().mockReturnValue(mockNode),
    helpers: { httpRequest: jest.fn() },
  };
}

function buildHookCtx(opts: {
  staticData?: Record<string, unknown>;
  mode?: string;
  toolName?: string;
  agentIds?: string[];
  webhookUrl?: string;
} = {}) {
  const staticData = opts.staticData ?? {};
  return {
    getWorkflowStaticData: jest.fn().mockReturnValue(staticData),
    getCredentials: jest.fn().mockResolvedValue({ apiKey: 'test-key' }),
    getNode: jest.fn().mockReturnValue(mockNode),
    getMode: jest.fn().mockReturnValue(opts.mode ?? 'trigger'),
    getWorkflow: jest.fn().mockReturnValue({ id: 'wf-123' }),
    getNodeWebhookUrl: jest.fn().mockReturnValue(opts.webhookUrl ?? 'https://hook.test/webhook'),
    getNodeParameter: jest.fn().mockImplementation((name: string) => {
      if (name === 'tool_name') return opts.toolName ?? 'update_ticket';
      if (name === 'flowbot_agent') return opts.agentIds ?? ['agent-1'];
    }),
    helpers: { httpRequest: jest.fn() },
  };
}

describe('UpdateTicketTrigger', () => {
  let node: UpdateTicketTrigger;

  beforeEach(() => {
    jest.clearAllMocks();
    node = new UpdateTicketTrigger();
  });

  // ─── webhook() ────────────────────────────────────────────────────────────

  describe('webhook()', () => {
    it('throws when integration header is absent', async () => {
      const ctx = buildWebhookCtx({ headers: {} });
      await expect(node.webhook.call(ctx as any)).rejects.toThrow('Missing authentication header');
    });

    it('returns body immediately when header is TEST_MODE', async () => {
      const ctx = buildWebhookCtx({
        headers: { 'integration-header': 'TEST_MODE' },
        body: { id: 'ticket-upd-1' },
      });
      const result = await node.webhook.call(ctx as any);
      expect(result).toEqual({ workflowData: [[{ json: { id: 'ticket-upd-1' } }]] });
    });

    it('accepts the upper-case header variant (Integration-Header)', async () => {
      const ctx = buildWebhookCtx({
        headers: { 'Integration-Header': 'TEST_MODE' },
        body: { id: 'ticket-upd-2' },
      });
      const result = await node.webhook.call(ctx as any);
      expect(result).toEqual({ workflowData: [[{ json: { id: 'ticket-upd-2' } }]] });
    });

    it('calls /verify-hook with correct headers and returns body on success', async () => {
      const mockRequest = jest.fn().mockResolvedValue({});
      MockedFlowbotClient.mockImplementation(() => ({ request: mockRequest } as any));

      const ctx = buildWebhookCtx({
        headers: { 'integration-header': 'secret-upd' },
        body: { id: 'ticket-upd-3' },
        staticData: { webhookId: 'sub-upd-999' },
      });
      const result = await node.webhook.call(ctx as any);

      expect(mockRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          url: '/verify-hook',
          method: 'GET',
          headers: expect.objectContaining({
            'Flowbot-WebhookSecret': 'secret-upd',
            'Flowbot-SubscriptionId': 'sub-upd-999',
          }),
        }),
      );
      expect(result).toEqual({ workflowData: [[{ json: { id: 'ticket-upd-3' } }]] });
    });

    it('throws NodeOperationError when /verify-hook fails', async () => {
      MockedFlowbotClient.mockImplementation(() => ({
        request: jest.fn().mockRejectedValue(new Error('Unauthorized')),
      } as any));

      const ctx = buildWebhookCtx({
        headers: { 'integration-header': 'bad-secret' },
        staticData: { webhookId: 'sub-upd-999' },
      });
      await expect(node.webhook.call(ctx as any)).rejects.toThrow('Invalid authentication header');
    });
  });

  // ─── checkExists() ────────────────────────────────────────────────────────

  describe('webhookMethods.default.checkExists()', () => {
    it('returns false when webhookId is absent', async () => {
      const ctx = buildHookCtx({ staticData: {} });
      expect(await node.webhookMethods.default.checkExists.call(ctx as any)).toBe(false);
    });

    it('returns true when webhookId is present', async () => {
      const ctx = buildHookCtx({ staticData: { webhookId: 'sub-upd-123' } });
      expect(await node.webhookMethods.default.checkExists.call(ctx as any)).toBe(true);
    });
  });

  // ─── create() ─────────────────────────────────────────────────────────────

  describe('webhookMethods.default.create()', () => {
    it('calls /sample-perform/n8n in manual mode', async () => {
      const mockRequest = jest.fn().mockResolvedValue({});
      MockedFlowbotClient.mockImplementation(() => ({ request: mockRequest } as any));

      const ctx = buildHookCtx({ mode: 'manual', webhookUrl: 'https://hook.test/webhook' });
      const result = await node.webhookMethods.default.create.call(ctx as any);

      expect(result).toBe(true);
      expect(mockRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          url: '/sample-perform/n8n',
          method: 'POST',
          headers: expect.objectContaining({ webhookUrl: 'https://hook.test/webhook' }),
        }),
      );
    });

    it('returns true in manual mode even if API call throws', async () => {
      MockedFlowbotClient.mockImplementation(() => ({
        request: jest.fn().mockRejectedValue(new Error('Network error')),
      } as any));

      const ctx = buildHookCtx({ mode: 'manual' });
      expect(await node.webhookMethods.default.create.call(ctx as any)).toBe(true);
    });

    it('returns true without subscribing when webhookId already exists', async () => {
      const mockRequest = jest.fn();
      MockedFlowbotClient.mockImplementation(() => ({ request: mockRequest } as any));

      const ctx = buildHookCtx({ staticData: { webhookId: 'already-exists' } });
      expect(await node.webhookMethods.default.create.call(ctx as any)).toBe(true);
      expect(mockRequest).not.toHaveBeenCalled();
    });

    it('calls /subscribe with correct body including UPDATE_TICKET_TRIGGER_KEY and stores id', async () => {
      const staticData: Record<string, unknown> = {};
      const mockRequest = jest.fn().mockResolvedValue({ id: 'upd-sub' });
      MockedFlowbotClient.mockImplementation(() => ({ request: mockRequest } as any));

      const ctx = buildHookCtx({
        staticData,
        toolName: 'update_ticket',
        agentIds: ['ag-1'],
        webhookUrl: 'https://hook.test/webhook',
      });
      const result = await node.webhookMethods.default.create.call(ctx as any);

      expect(result).toBe(true);
      expect(staticData.webhookId).toBe('upd-sub');
      expect(mockRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          url: '/subscribe',
          method: 'POST',
          body: expect.objectContaining({
            hookUrl: 'https://hook.test/webhook',
            toolName: 'update_ticket',
            agentId: ['ag-1'],
            triggerKey: 'UPDATE_TICKET_TRIGGER_KEY',
          }),
        }),
      );
    });

    it('uses response.subscriptionId as fallback when response.id is absent', async () => {
      const staticData: Record<string, unknown> = {};
      MockedFlowbotClient.mockImplementation(() => ({
        request: jest.fn().mockResolvedValue({ subscriptionId: 'upd-alt-sub' }),
      } as any));

      const ctx = buildHookCtx({ staticData });
      await node.webhookMethods.default.create.call(ctx as any);

      expect(staticData.webhookId).toBe('upd-alt-sub');
    });

    it('throws NodeOperationError when subscribe fails', async () => {
      MockedFlowbotClient.mockImplementation(() => ({
        request: jest.fn().mockRejectedValue(new Error('Conflict')),
      } as any));

      const ctx = buildHookCtx({ staticData: {} });
      await expect(node.webhookMethods.default.create.call(ctx as any)).rejects.toThrow('Subscription failed');
    });
  });

  // ─── delete() ─────────────────────────────────────────────────────────────

  describe('webhookMethods.default.delete()', () => {
    it('returns true without calling unsubscribe when no webhookId stored', async () => {
      const mockRequest = jest.fn();
      MockedFlowbotClient.mockImplementation(() => ({ request: mockRequest } as any));

      const ctx = buildHookCtx({ staticData: {} });
      expect(await node.webhookMethods.default.delete.call(ctx as any)).toBe(true);
      expect(mockRequest).not.toHaveBeenCalled();
    });

    it('calls /unsubscribe and clears webhookId', async () => {
      const staticData: Record<string, unknown> = { webhookId: 'upd-del-sub' };
      const mockRequest = jest.fn().mockResolvedValue({});
      MockedFlowbotClient.mockImplementation(() => ({ request: mockRequest } as any));

      const ctx = buildHookCtx({ staticData });
      const result = await node.webhookMethods.default.delete.call(ctx as any);

      expect(result).toBe(true);
      expect(staticData.webhookId).toBeUndefined();
      expect(mockRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          url: '/unsubscribe',
          method: 'POST',
          body: { id: 'upd-del-sub' },
        }),
      );
    });

    it('still clears webhookId and returns true when unsubscribe throws', async () => {
      const staticData: Record<string, unknown> = { webhookId: 'upd-del-sub' };
      MockedFlowbotClient.mockImplementation(() => ({
        request: jest.fn().mockRejectedValue(new Error('Already gone')),
      } as any));

      const ctx = buildHookCtx({ staticData });
      const result = await node.webhookMethods.default.delete.call(ctx as any);

      expect(result).toBe(true);
      expect(staticData.webhookId).toBeUndefined();
    });
  });
});
