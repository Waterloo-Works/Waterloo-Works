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
