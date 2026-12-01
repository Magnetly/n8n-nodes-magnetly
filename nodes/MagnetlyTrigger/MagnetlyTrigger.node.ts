import type {
	IDataObject,
	IHookFunctions,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes } from 'n8n-workflow';
import { hookBody } from '../shared/requests';
import { headerValue, verifyWebhookSignature } from '../shared/signature';
import { getTools, magnetlyApiRequest } from '../shared/transport';

/** What the trigger keeps about the hook it subscribed, in the workflow's static data. */
interface HookState extends IDataObject {
	webhookId?: string;
	webhookUrl?: string;
	tool?: string;
	signingSecret?: string;
}

/** The HTTP status of a failed request, whichever shape the error has. */
function statusOf(error: unknown): number | undefined {
	const candidate = error as {
		httpCode?: string;
		response?: { status?: number };
		cause?: { status?: number; response?: { status?: number } };
	};
	const status =
		candidate?.httpCode ??
		candidate?.response?.status ??
		candidate?.cause?.status ??
		candidate?.cause?.response?.status;
	return status === undefined ? undefined : Number(status);
}

export class MagnetlyTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Magnetly Trigger',
		name: 'magnetlyTrigger',
		icon: { light: 'file:magnetly.svg', dark: 'file:magnetly.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["event"]}}',
		description: 'Starts the workflow when a visitor completes a Magnetly tool',
		defaults: {
			name: 'Magnetly Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'magnetlyApi',
				required: true,
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'New Lead',
						value: 'lead.created',
						description: 'A visitor completed one of your tools',
					},
				],
				default: 'lead.created',
			},
			{
				displayName: 'Tool Name or ID',
				name: 'tool',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getToolsWithAll' },
				default: '',
				description:
					'Only the leads of this tool. Leave "All tools" to get the leads of every tool, those created later included. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
		],
	};

	methods = {
		loadOptions: {
			async getToolsWithAll(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return [{ name: 'All Tools', value: '' }, ...(await getTools.call(this))];
			},
		},
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const state = this.getWorkflowStaticData('node') as HookState;
				if (!state.webhookId || !state.signingSecret) return false;

				const webhookUrl = this.getNodeWebhookUrl('default');
				const tool = (this.getNodeParameter('tool', '') as string) || '';
				if (state.webhookUrl === webhookUrl && (state.tool ?? '') === tool) return true;

				// The workflow's URL or its tool changed: the old hook is unsubscribed, a new one made.
				try {
					await magnetlyApiRequest.call(this, 'DELETE', `/hooks/${state.webhookId}`);
				} catch (error) {
					if (statusOf(error) !== 404) throw new NodeApiError(this.getNode(), error as JsonObject);
					this.logger.debug('Magnetly hook already gone', { webhookId: state.webhookId });
				}
				delete state.webhookId;
				delete state.webhookUrl;
				delete state.tool;
				delete state.signingSecret;
				return false;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const webhookUrl = this.getNodeWebhookUrl('default') as string;
				const tool = (this.getNodeParameter('tool', '') as string) || '';
				const response = await magnetlyApiRequest.call(this, 'POST', '/hooks', {
					body: hookBody(webhookUrl, tool || undefined),
				});
				if (typeof response.id !== 'string' || typeof response.signing_secret !== 'string') {
					return false;
				}

				const state = this.getWorkflowStaticData('node') as HookState;
				state.webhookId = response.id;
				state.webhookUrl = webhookUrl;
				state.tool = tool;
				state.signingSecret = response.signing_secret;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const state = this.getWorkflowStaticData('node') as HookState;
				if (state.webhookId) {
					try {
						await magnetlyApiRequest.call(this, 'DELETE', `/hooks/${state.webhookId}`);
					} catch (error) {
						// 404: the merchant deleted the hook in Magnetly, or its API key was revoked.
						if (statusOf(error) !== 404) {
							this.logger.warn('Could not delete the Magnetly hook', {
								webhookId: state.webhookId,
								error: (error as Error).message,
							});
							return false;
						}
						this.logger.debug('Magnetly hook already gone', { webhookId: state.webhookId });
					}
				}
				delete state.webhookId;
				delete state.webhookUrl;
				delete state.tool;
				delete state.signingSecret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const request = this.getRequestObject();
		const state = this.getWorkflowStaticData('node') as HookState;
		const rawBody = (request as { rawBody?: Buffer }).rawBody;

		const verified =
			rawBody !== undefined &&
			verifyWebhookSignature(
				{
					id: headerValue(request.headers, 'webhook-id'),
					timestamp: headerValue(request.headers, 'webhook-timestamp'),
					signature: headerValue(request.headers, 'webhook-signature'),
				},
				rawBody.toString('utf8'),
				state.signingSecret ?? '',
				Math.floor(Date.now() / 1000),
			);
		if (!verified) {
			const response = this.getResponseObject();
			response.status(401).json({ message: 'Invalid signature' });
			return { noWebhookResponse: true };
		}

		const body = this.getBodyData() as { type?: string; data?: IDataObject };
		const event = this.getNodeParameter('event', 'lead.created') as string;
		if (body.type !== event || !body.data) {
			// Another event type: acknowledged, the workflow does not run.
			return { webhookResponse: { received: true } };
		}

		return {
			workflowData: [this.helpers.returnJsonArray(body.data)],
		};
	}
}
