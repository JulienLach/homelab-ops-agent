import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export interface FakeServer {
    url: string;
    requests: { url: string; headers: IncomingMessage["headers"]; body: unknown }[];
    close: () => void;
}

// Vrai serveur HTTP local qui joue le rôle d'Ollama, de l'API Docker ou de Hermes dans les tests
export async function startFakeServer(
    handler: (req: IncomingMessage, body: unknown, res: ServerResponse) => void,
): Promise<FakeServer> {
    const requests: FakeServer["requests"] = [];
    const server = createServer((req, res) => {
        let raw = "";
        req.on("data", (chunk) => (raw += chunk));
        req.on("end", () => {
            const body = raw ? JSON.parse(raw) : null;
            requests.push({ url: req.url ?? "", headers: req.headers, body });
            handler(req, body, res);
        });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    return { url: `http://127.0.0.1:${port}`, requests, close: () => server.close() };
}

export function sendJson(res: ServerResponse, payload: unknown): void {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(payload));
}
