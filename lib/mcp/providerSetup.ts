export const claudeDirectoryURL = "https://claude.ai/directory/waterloo?ref=waterloo.app";
export const intro = "Add Waterloo to your AI app to find and compare public jobs.";
export const config = "Add a remote MCP server named Waterloo. Paste the URL and choose Streamable HTTP with no authentication. Leave headers blank.";

export function providers(endpoint: string, chatgptURL = "https://chatgpt.com/?ref=waterloo.app") {
  return [
    { name: "Claude", href: claudeDirectoryURL, tip: "Add Waterloo, then choose Connect if prompted." },
    {
      name: "ChatGPT", href: chatgptURL,
      tip: "Choose Plugins → + → Add custom MCP server. Name it Waterloo, paste the URL and choose No authentication. Review the warning and select Create as a plugin. Your workspace must allow custom plugins.",
    },
    {
      name: "Grok", href: "https://grok.com/connectors?ref=waterloo.app",
      tip: "Choose New Connector → Custom. Paste the URL and leave headers blank.",
    },
    {
      name: "Gemini", href: "https://gemini.google.com/apps?ref=waterloo.app",
      tip: "In Connected Apps, choose Custom apps → Add a custom app. Paste the URL and select Next. Available on the web in English for US adults with a personal account and History on.",
    },
    { name: "Codex", tip: "Run in your terminal, then start a new chat.", command: `codex mcp add waterloo --url ${endpoint}` },
    {
      name: "Claude Code", tip: "Run in your project folder, then start a chat there.",
      command: `claude mcp add --transport http waterloo ${endpoint}`,
    },
    { name: "Other", tip: config },
  ] as const;
}

export type SetupChoice = ReturnType<typeof providers>[number];

export function guideSteps(endpoint: string) {
  return providers(endpoint).map(choice => {
    const title = "href" in choice ? `[${choice.name}](${choice.href})` : choice.name;
    const command = "command" in choice ? ` \`${choice.command}\`` : "";
    return `- ${title}: ${choice.tip}${command}`;
  });
}

type List<Node> = {
  variant: "list";
  chatgptPluginsURL: string;
  extras: { Perplexity: Node; Cursor: Node };
  row: (choice: SetupChoice) => Node;
  group: (section: "list", children: Node[]) => Node;
};

type Tabs<Node> = {
  variant: "tabs";
  privacy: Node;
  tab: (choice: SetupChoice, index: number) => { button: Node; panel: Node };
  group: (section: "picker" | "chips" | "instructions", children: Node[]) => Node;
};

// Keep the section order here. The app supplies React controls, the Worker supplies static HTML.
export function renderSetup<Node>(endpoint: string, view: (List<Node> | Tabs<Node>) & {
  copy: (url: string) => Node;
}): Node[] {
  const field = view.copy(endpoint);
  if (view.variant === "list") {
    const rows = new Map(providers(endpoint, view.chatgptPluginsURL).map(choice => [choice.name, view.row(choice)]));
    const order = ["ChatGPT", "Claude", "Gemini", "Grok", "Perplexity", "Claude Code", "Codex", "Cursor", "Other"] as const;
    return [field, view.group("list", order.map(name =>
      name === "Cursor" || name === "Perplexity" ? view.extras[name] : rows.get(name)!,
    ))];
  }
  const tabs = providers(endpoint).map(view.tab);
  return [field, view.privacy, view.group("picker", [
    view.group("chips", tabs.map(tab => tab.button)),
    view.group("instructions", tabs.map(tab => tab.panel)),
  ])];
}
