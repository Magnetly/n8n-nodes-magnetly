# n8n-nodes-magnetly

This is an n8n community node package. It lets you use [Magnetly](https://magnetly.co) in your
n8n workflows.

Magnetly builds interactive tools for e-commerce sites (product quizzes, calculators, lead forms)
from a conversation. Each time a visitor completes one of your tools, Magnetly records a **lead**:
the visitor's contact details, answers, result and recommended products. These nodes send each
new lead to your workflow as it happens, and read your leads and tools on demand.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/)
workflow automation platform.

- [Installation](#installation)
- [Nodes and operations](#nodes-and-operations)
- [Credentials](#credentials)
- [Compatibility](#compatibility)
- [Usage](#usage)
- [Example workflows](#example-workflows)
- [Resources](#resources)
- [Version history](#version-history)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/)
in the n8n community nodes documentation, and install the package `n8n-nodes-magnetly`.

## Nodes and operations

### Magnetly Trigger

Starts the workflow on an event of your Magnetly workspace.

| Event | When |
|---|---|
| New Lead | A visitor completes one of your tools |

- **Tool** (optional): only the leads of this tool. Leave "All Tools" to receive the leads of
  every tool, those created later included.
- When you activate the workflow (or listen for a test event), the trigger subscribes its webhook
  URL to Magnetly (`POST /api/v1/hooks`, shown as "Webhook via n8n" in Magnetly's Integrations);
  when you deactivate it, it unsubscribes (`DELETE /api/v1/hooks/{id}`).
- Each delivery is signed after [Standard Webhooks](https://www.standardwebhooks.com). The trigger
  verifies the signature with the secret Magnetly returned when it subscribed, and refuses a
  delivery that is unsigned, signed with another secret, or more than 5 minutes old (HTTP 401).
- Output: one item, the lead (see [Lead fields](#lead-fields)).

### Magnetly

| Resource | Operation | |
|---|---|---|
| Lead | Get Many | The workspace's leads, newest first. Filter by tool; Return All, or up to a Limit. Pages of 100 are read until the limit or the last lead. |
| Tool | Get Many | The workspace's tools: `id`, `name`, `published`. |

The Magnetly node can also be used as a tool by n8n's AI Agent.

### Lead fields

Each lead is a JSON object:

| Field | |
|---|---|
| `id` | `ses_…`, stable: the same lead has the same id in the trigger and in Get Many |
| `submitted_at` | When the visitor completed the tool (ISO 8601, UTC) |
| `workspace` | `id`, `name` |
| `tool` | `id`, `name`, `version` |
| `contact` | `email`, `first_name`, `last_name`, `phone`, `linkedin_url` (each `null` when the tool did not ask), `consent.given`, `consent.text` |
| `answers` | Each answer: `key`, `question`, `answer` (in the visitor's words), `value` |
| `answers_by_key` | `key` → `answer`, handy for mapping fields |
| `output` | What the result screen said: `key`, `label`, `value` |
| `output_by_key` | `key` → `value` |
| `recommended_products` | `id`, `name`, `price`, `image_url`, `reason` |
| `provenance` | `channel`, `page`, `referrer_host`, `device`, `utm`, `embed_id` |

New fields may be added; existing ones do not change.

## Credentials

You need a Magnetly workspace whose plan includes lead destinations, and an API key of it.

1. In Magnetly, open **Workspace settings > Integrations > API keys** and click **Create API
   key**. Name it "n8n". Copy the key: it starts with `mgk_` and is shown only once.
2. In n8n, create a **Magnetly API** credential:
   - **API Key**: the key you copied.
   - **Base URL**: leave `https://v2.magnetly.co` unless Magnetly gave you another address (the
     API keys section shows it).
3. Save: n8n tests the credential by reading the workspace it reaches (`GET /api/v1/me`).

A key reaches one workspace. Revoking it in Magnetly stops it at once and removes every webhook
it subscribed; create one key per app so that revoking one leaves the others working.

## Compatibility

Built with `@n8n/node-cli` 1.4 and `n8n-workflow` 3.4 (n8n nodes API version 1). Requires an
n8n version that runs community nodes; self-hosted instances need community packages enabled.

## Usage

- **Test events**: click "Listen for test event" on the trigger, then complete your tool once from
  its hosted link or from your site. The editor's Preview in Magnetly never sends leads.
- **Past leads**: the trigger receives the leads completed after it subscribed. To read earlier
  ones, use the Magnetly node, Lead > Get Many.
- **Duplicates**: Magnetly retries a delivery that fails (timeout, network error, 5xx) for about
  45 hours; a lead's `id` stays the same, deduplicate on it if your workflow must run once per
  lead.
- **Removed workflows**: a workflow deleted while active may leave its webhook subscribed; delete
  it in Magnetly's Integrations, or revoke the key.
- **Rate limits**: 120 requests per minute per key. Lead > Get Many with Return All reads 100
  leads per request.

## Example workflows

**Add each new lead to a CRM**

1. Magnetly Trigger, event New Lead, tool "Skin routine quiz".
2. An IF node on `{{ $json.contact.consent.given }}`.
3. Your CRM node (HubSpot, Pipedrive…), mapping `{{ $json.contact.email }}`,
   `{{ $json.contact.first_name }}` and `{{ $json.answers_by_key.skin_type }}`.

**Weekly export of leads to a spreadsheet**

1. Schedule Trigger, every Monday.
2. Magnetly, Lead > Get Many, Return All, filter Tool.
3. A Filter node keeping `submitted_at` within the last 7 days.
4. Google Sheets, Append Row.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Magnetly](https://magnetly.co)
- [Standard Webhooks](https://www.standardwebhooks.com)

## Version history

### 0.1.1

Published from GitHub Actions with npm provenance. Same features as 0.1.0.

### 0.1.0

First version: Magnetly Trigger (New Lead) and Magnetly (Lead > Get Many, Tool > Get Many).
