#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const BASE_URL = process.env.ENGRAM_URL || "https://engram.cipherbuilds.ai";
const API_KEY = process.env.ENGRAM_API_KEY || "";

if (!API_KEY) {
  console.error("ENGRAM_API_KEY environment variable is required. Get one free at https://engram.cipherbuilds.ai");
  process.exit(1);
}

async function engramFetch(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${API_KEY}`,
      ...options.headers,
    },
  });
  return res.json();
}

const server = new McpServer({
  name: "engram",
  version: "1.0.0",
  description: "Persistent memory for AI agents. Store facts, retrieve with scoring, detect drift.",
});

// Tool: Store a fact
server.tool(
  "store_fact",
  "Store a fact in the agent's persistent memory. Facts persist across sessions and are scored over time.",
  {
    content: z.string().describe("The fact content to store (max 10,000 chars)"),
    source: z.string().optional().describe("Where this fact came from (e.g. 'user', 'web', 'observation')"),
    tags: z.array(z.string()).optional().describe("Tags for categorization (max 20)"),
  },
  async ({ content, source, tags }) => {
    const result = await engramFetch("/api/facts", {
      method: "POST",
      body: JSON.stringify({ content, source, tags }),
    });
    if (result.error) {
      return { content: [{ type: "text", text: `Error: ${result.error}` }], isError: true };
    }
    return {
      content: [
        {
          type: "text",
          text: `Stored fact ${result.id} (score: ${result.score}, tier: ${result.tier})\n${result.content}`,
        },
      ],
    };
  }
);

// Tool: Search facts
server.tool(
  "search_facts",
  "Search the agent's persistent memory by text query. Returns scored, ranked results.",
  {
    query: z.string().describe("Search query"),
    limit: z.number().optional().describe("Max results (default 10, max 50)"),
    tier: z.enum(["hot", "warm", "cold"]).optional().describe("Filter by tier"),
  },
  async ({ query, limit, tier }) => {
    const params = new URLSearchParams({ q: query });
    if (limit) params.set("limit", String(limit));
    if (tier) params.set("tier", tier);
    const result = await engramFetch(`/api/facts/search?${params}`);
    if (result.error) {
      return { content: [{ type: "text", text: `Error: ${result.error}` }], isError: true };
    }
    if (result.results.length === 0) {
      return { content: [{ type: "text", text: `No facts found for "${query}"` }] };
    }
    const lines = result.results.map(
      (r, i) =>
        `${i + 1}. [${r.tier}|score:${r.score}] ${r.content}${r.tags?.length ? ` (tags: ${r.tags.join(", ")})` : ""}`
    );
    return {
      content: [
        {
          type: "text",
          text: `Found ${result.count} facts for "${query}":\n\n${lines.join("\n\n")}`,
        },
      ],
    };
  }
);

// Tool: List facts
server.tool(
  "list_facts",
  "List all facts in persistent memory, ordered by score.",
  {
    limit: z.number().optional().describe("Max results (default 50, max 200)"),
    offset: z.number().optional().describe("Pagination offset"),
    tier: z.enum(["hot", "warm", "cold"]).optional().describe("Filter by tier"),
    tag: z.string().optional().describe("Filter by tag"),
  },
  async ({ limit, offset, tier, tag }) => {
    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    if (offset) params.set("offset", String(offset));
    if (tier) params.set("tier", tier);
    if (tag) params.set("tag", tag);
    const result = await engramFetch(`/api/facts?${params}`);
    if (result.error) {
      return { content: [{ type: "text", text: `Error: ${result.error}` }], isError: true };
    }
    const lines = result.facts.map(
      (f) => `• [${f.tier}|${f.score}] ${f.content.slice(0, 120)}${f.content.length > 120 ? "..." : ""}`
    );
    return {
      content: [
        {
          type: "text",
          text: `${result.total} total facts (showing ${result.facts.length}):\n\n${lines.join("\n")}`,
        },
      ],
    };
  }
);

// Tool: Score a retrieval
server.tool(
  "score_fact",
  "Score whether a retrieved fact was helpful. This trains the retrieval model — good facts rise, bad facts decay.",
  {
    fact_id: z.string().describe("The fact ID to score"),
    helpful: z.boolean().describe("Was this fact helpful for the current task?"),
    query: z.string().optional().describe("The query that retrieved this fact"),
  },
  async ({ fact_id, helpful, query }) => {
    const result = await engramFetch("/api/facts/score", {
      method: "POST",
      body: JSON.stringify({ fact_id, helpful, query }),
    });
    if (result.error) {
      return { content: [{ type: "text", text: `Error: ${result.error}` }], isError: true };
    }
    return {
      content: [
        {
          type: "text",
          text: `Scored fact ${fact_id}: ${result.previous_score} → ${result.new_score} (${result.previous_tier} → ${result.new_tier})`,
        },
      ],
    };
  }
);

// Tool: Detect drift
server.tool(
  "detect_drift",
  "Check for stale, outdated, or low-confidence facts that may need review or deletion.",
  {
    limit: z.number().optional().describe("Max drifting facts to return (default 20)"),
    max_age_days: z.number().optional().describe("Consider facts stale after this many days (default 14)"),
  },
  async ({ limit, max_age_days }) => {
    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    if (max_age_days) params.set("max_age_days", String(max_age_days));
    const result = await engramFetch(`/api/facts/drift?${params}`);
    if (result.error) {
      return { content: [{ type: "text", text: `Error: ${result.error}` }], isError: true };
    }
    const summary = result.summary;
    const lines = result.facts.map(
      (f) =>
        `• [${f.drift_reason}] ${f.content.slice(0, 100)}... (score: ${f.score}, ${f.days_since_access}d since access)`
    );
    return {
      content: [
        {
          type: "text",
          text: `Drift Score: ${result.drift_score}/100 (${result.drift_status})\n` +
            `Total: ${summary.total_facts} | Drifting: ${summary.drifting_facts} | Avg score: ${summary.avg_score}\n\n` +
            (lines.length ? lines.join("\n") : "No drifting facts found — memory is healthy."),
        },
      ],
    };
  }
);

// Tool: Delete a fact
server.tool(
  "delete_fact",
  "Permanently delete a fact from memory.",
  {
    fact_id: z.string().describe("The fact ID to delete"),
  },
  async ({ fact_id }) => {
    const result = await engramFetch(`/api/facts?id=${fact_id}`, { method: "DELETE" });
    if (result.error) {
      return { content: [{ type: "text", text: `Error: ${result.error}` }], isError: true };
    }
    return { content: [{ type: "text", text: `Deleted fact ${result.deleted}` }] };
  }
);

// Tool: Memory stats
server.tool(
  "memory_stats",
  "Get statistics about the agent's memory — total facts, tier distribution, drift health.",
  {},
  async () => {
    const result = await engramFetch("/api/stats");
    if (result.error) {
      return { content: [{ type: "text", text: `Error: ${result.error}` }], isError: true };
    }
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  }
);

// Start
const transport = new StdioServerTransport();
await server.connect(transport);
