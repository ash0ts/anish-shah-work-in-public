"use client";

import { ApiConnectorPanel } from "./ApiConnectorPanel";
import type { ProviderMeta, ProviderPanelProps } from "./model";

const meta: ProviderMeta = {
  stream: "Read",
  title: "Hardcover",
  requirement: "API token",
  sources: [
    {
      href: "https://docs.hardcover.app/api/getting-started/",
      label: "Read API setup",
    },
    {
      href: "https://hardcover.app/account/api/keys/new?scope=read:me:content+read:library",
      label: "Create a read-only key",
    },
    {
      href: "https://hardcover.app/account/api",
      label: "Manage API keys",
    },
  ],
  summary:
    "Connect the owner library with a personal API token. The authenticated account supplies the public profile link, and only books marked Public on Hardcover are published.",
  recovery:
    "A key expires on the date chosen when it was created, and Hardcover may reset keys during its beta. When Studio asks for a new one, create a key, replace the credential, then refresh. After a rate limit, wait before retrying.",
};

export function HardcoverConnectorPanel(props: ProviderPanelProps) {
  return <ApiConnectorPanel {...props} meta={meta} />;
}
