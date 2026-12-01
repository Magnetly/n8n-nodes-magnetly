import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { leadsQuery, nextPageSize } from '../shared/requests';
import { getTools, magnetlyApiRequest } from '../shared/transport';

export class Magnetly implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Magnetly',
		name: 'magnetly',
		icon: { light: 'file:magnetly.svg', dark: 'file:magnetly.dark.svg' },
		group: ['input'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Read the leads and tools of a Magnetly workspace',
		defaults: {
			name: 'Magnetly',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'magnetlyApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Lead', value: 'lead' },
					{ name: 'Tool', value: 'tool' },
				],
				default: 'lead',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['lead'] } },
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'Get many leads, newest first',
						action: 'Get many leads',
					},
				],
				default: 'getAll',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['tool'] } },
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'Get many tools of the workspace',
						action: 'Get many tools',
					},
				],
				default: 'getAll',
			},
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				displayOptions: { show: { operation: ['getAll'] } },
				default: false,
				description: 'Whether to return all results or only up to a given limit',
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				displayOptions: { show: { operation: ['getAll'], returnAll: [false] } },
				typeOptions: { minValue: 1 },
				default: 50,
				description: 'Max number of results to return',
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				displayOptions: { show: { resource: ['lead'], operation: ['getAll'] } },
				default: {},
				options: [
					{
						displayName: 'Tool Name or ID',
						name: 'tool',
						type: 'options',
						typeOptions: { loadOptionsMethod: 'getTools' },
						default: '',
						description:
							'Only the leads of this tool. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
					},
				],
			},
		],
	};

	methods = {
		loadOptions: {
			getTools,
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
				const limit = returnAll ? 0 : (this.getNodeParameter('limit', i, 50) as number);

				let results: IDataObject[];
				if (resource === 'lead' && operation === 'getAll') {
					const filters = this.getNodeParameter('filters', i, {}) as { tool?: string };
					results = await getLeads.call(this, returnAll, limit, filters.tool);
				} else if (resource === 'tool' && operation === 'getAll') {
					const response = await magnetlyApiRequest.call(this, 'GET', '/tools');
					const tools = (response.data as IDataObject[] | undefined) ?? [];
					results = returnAll ? tools : tools.slice(0, limit);
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`The operation "${operation}" is not supported for "${resource}"`,
						{ itemIndex: i },
					);
				}

				for (const result of results) {
					returnData.push({ json: result, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}

/** Reads leads page by page (`before` the last one) until the limit, or the end when all. */
async function getLeads(
	this: IExecuteFunctions,
	returnAll: boolean,
	limit: number,
	tool: string | undefined,
): Promise<IDataObject[]> {
	const leads: IDataObject[] = [];
	let before: string | undefined;

	for (;;) {
		const pageSize = nextPageSize(returnAll, limit, leads.length);
		if (pageSize === 0) break;
		const response = await magnetlyApiRequest.call(this, 'GET', '/leads', {
			qs: leadsQuery({ limit: pageSize, tool: tool || undefined, before }),
		});
		const page = (response.data as IDataObject[] | undefined) ?? [];
		leads.push(...page);
		if (response.has_more !== true || page.length === 0) break;
		before = String(page[page.length - 1].id);
	}

	return leads;
}
