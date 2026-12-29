import { STYLESHEET_CHECK } from "@/lib/release-refresh";
import { requestCspNonce } from "@/lib/server/csp";

export async function StylesheetCheck() {
  return (
    <script
      nonce={await requestCspNonce()}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: STYLESHEET_CHECK }}
    />
  );
}
