import net from "node:net";
import os from "node:os";

const port = Number(process.env.DSH_WEB_PORT || 3080);
let host = process.env.DSH_WEB_HOST;
if (!host) {
  for (const rows of Object.values(os.networkInterfaces())) {
    for (const row of rows || []) {
      if (row.family === "IPv4" && !row.internal) {
        host = row.address;
        break;
      }
    }
    if (host) break;
  }
}
if (!host) process.exit(1);

const socket = net.connect({ host, port });
socket.setTimeout(3000);
socket.on("connect", () => {
  socket.end();
  process.exit(0);
});
socket.on("timeout", () => {
  socket.destroy();
  process.exit(1);
});
socket.on("error", () => process.exit(1));
