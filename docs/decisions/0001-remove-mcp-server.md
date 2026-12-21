# 1. Remove the sample MCP server

- **Status:** Accepted
- **Date:** 2026-12-02
- **Issue / PR:** #84, #121

## Context

`mcpserver/` was added in November 2025 (commit `7041d13`) as a sample Model Context Protocol (MCP) server, which lets an AI assistant call application functions. It had an `add` tool and a `find_racer` tool, and neither was connected to the derby API. `.vscode/mcp.json` registered it in VS Code.

Keeping it meant one more package to install, understand, and maintain, and it made the codebase look like it supported an AI or agentic interface when it didn't.

## Decision

Remove `mcpserver/` and `.vscode/mcp.json`. We don't expect this web app to need an MCP server or an agentic interface. Organizers and families use it through the web UI and the REST API.

## Consequences

- One less package to install, build, and keep up to date.
- AI coding agents working on the repo (see `CLAUDE.md`) are unaffected. They work on the code and don't need an MCP server inside the app.
- If an agentic interface is wanted later, the sample is in git history at commit `7041d13`, but a new server should be built against the REST API with the access rules from #75.
