# AI assistant resources

This folder contains the prompt and contract resources used by the manager's AI
assistant and configuration wizard.

| File | Purpose |
|---|---|
| `instructions.md` | System instructions for the assistant. |
| `design-rules.md` | Guidelines for a good home-visualization (pages, widgets, state, accessibility). |
| `question-rules.md` | How and when the assistant asks the user questions. |
| `inventory.schema.json` | Normalized inventory returned by the server-side import endpoint. |
| `tools.json` | JSON-schema definitions of the tools the assistant can call in the manager. |

The prompt files are strong guidelines, not authoritative specifications. The
authoritative source for syntax is the matching XSD and for behavior the
CometVisu manual and runtime.

## Tool contract

The manager executes all tools. The server gateway only forwards messages and
tool definitions to the configured OpenAI-compatible endpoint and streams the
response. Tools are declared as OpenAI-compatible function tools and executed
inside the manager against the open editor document.

Read tools: `get_config`, `get_selection`, `get_page_tree`, `describe_widget`,
`search_schema`, `list_templates`, `get_template`, `list_addresses`,
`get_inventory`, `validate_config`.

Write tools: `apply_config`, `apply_element`, `insert_element`, `create_config`.
Every write tool validates first and is applied as one undo step.
