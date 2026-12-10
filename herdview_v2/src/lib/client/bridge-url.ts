/*
 * The local bridge's WebSocket endpoint: the page's own origin (`/ws` is the bridge's, proxied by
 * the server), else the development bridge. Never a URL with a token.
 */
export function defaultUrl(): string {
  if (typeof location !== "undefined" && location.protocol.startsWith("http")) {
    return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
  }
  return "ws://127.0.0.1:7474/ws";
}
