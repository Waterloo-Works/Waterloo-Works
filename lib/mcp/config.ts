// The preview hosts only the setup page. Always copy the live, read-only connector URL.
export const endpoint = "https://mcp.waterloo.app";
export const headers = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
export const site = "";
export const art = "/illustrations/search.svg";
export const claudeDirectoryURL = "https://claude.ai/directory/waterloo?ref=waterloo.app";
export const claudeCodeCommand = "claude mcp add --transport http waterloo " + endpoint;
export const codexCommand = "codex mcp add waterloo --url " + endpoint;
export const cursorInstallURL = "https://cursor.com/install-mcp?name=Waterloo&config="
  + encodeURIComponent(btoa(JSON.stringify({ url: endpoint }))) + "&ref=waterloo.app";
export const chatgptPluginsURL = "https://chatgpt.com/plugins?ref=waterloo.app";

const connect = "Add Waterloo's job search MCP server, " + endpoint + " (read-only, no login or API key).";
// claude mcp add defaults to the current folder's local scope, and the deep link opens Claude Code in
// the home folder, so the prompt adds Waterloo at user scope where every project finds it. Other
// agents' add commands can default to project scope too, hence user-level settings in the last prompt.
export const setupPrompts = {
  claudeCode: connect + " Run `claude mcp add --transport http --scope user waterloo " + endpoint + "`.",
  codex: connect + " Run `" + codexCommand + "`.",
  cursor: connect + " Add " + JSON.stringify({ mcpServers: { waterloo: { url: endpoint } } })
    + " to ~/.cursor/mcp.json, keeping any existing servers.",
  other: connect + " Register it as a remote MCP server named waterloo (Streamable HTTP, no headers) in my user-level settings so every project sees it, keeping existing settings.",
};
// Each app's documented deep link only fills its composer; the person reads the prompt and sends it.
export const agentLinks = {
  claudeCode: "claude-cli://open?q=" + encodeURIComponent(setupPrompts.claudeCode),
  codex: "codex://new?prompt=" + encodeURIComponent(setupPrompts.codex),
  cursor: "cursor://anysphere.cursor-deeplink/prompt?text=" + encodeURIComponent(setupPrompts.cursor),
};
