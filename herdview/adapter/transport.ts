import { createConnection } from "node:net";
import { Readable } from "node:stream";
import type { HcTransport } from "./hc/connection.ts";

/** A core's socket as the `HcTransport` the vendored framed client takes (Unix socket, or a named pipe's path). */
export function socketTransport(path: string): HcTransport {
  const socket = createConnection(path);
  return {
    readable: Readable.toWeb(socket) as ReadableStream<Uint8Array>,
    write: (bytes) => {
      socket.write(bytes);
    },
    exited: new Promise((resolve) => socket.once("close", resolve)),
    kill: () => socket.destroy(),
  };
}
