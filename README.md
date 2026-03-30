# Engram MCP Server

Persistent memory for AI agents. Store facts, retrieve with scoring, detect knowledge drift.

Works with Claude Desktop, Cursor, VS Code, Windsurf, and any MCP-compatible client.

## Quick Start

### 1. Get your API key (free)

```bash
curl -X POST https://engram.cipherbuilds.ai/api/agents \
  -H "Content-Type: application/json" \
  -d '{"name": "my-agent"}'
```

Save the `api_key` from the response.

### 2. Configure your MCP client

**Claude Desktop** (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "engram": {
      "command": "node",
      "args": ["/path/to/engram-mcp/index.mjs"],
      "env": {
        "ENGRAM_API_KEY": "eng_your_key_here"
      }
    }
  }
}
```

**Cursor / VS Code** (`.cursor/mcp.json` or `.vscode/mcp.json`):

```json
{
  "servers": {
    "engram": {
      "command": "node",
      "args": ["/path/to/engram-mcp/index.mjs"],
      "env": {
        "ENGRAM_API_KEY": "eng_your_key_here"
      }
    }
  }
}
```

## Tools

| Tool | Description |
|------|-------------|
| `store_fact` | Store a fact in persistent memory |
| `search_facts` | Search memory by text query (scored + ranked) |
| `list_facts` | List all facts with filtering |
| `score_fact` | Rate if a retrieval was helpful (trains scoring) |
| `detect_drift` | Find stale/outdated facts needing review |
| `delete_fact` | Remove a fact permanently |
| `memory_stats` | Get memory health statistics |

## How It Works

- **Store** facts from any source (conversations, web, observations)
- **Retrieve** with text search — results ranked by relevance + confidence score
- **Score** retrievals as helpful/unhelpful — good facts rise, bad facts decay
- **Detect drift** — find facts that are stale, unaccessed, or losing confidence
- Facts move through tiers: **hot** (score ≥ 0.7) → **warm** (≥ 0.3) → **cold** (< 0.3)

## Pricing

- **Free**: 1 agent, 10,000 facts
- **Pro** ($29/mo): Unlimited agents, 100K facts, priority support
- **Team** ($99/mo): Team access, 500K facts, webhooks

Get started free at [engram.cipherbuilds.ai](https://engram.cipherbuilds.ai)

## License

MIT
