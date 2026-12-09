import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sendJson, startFakeServer, type FakeServer } from "./helpers/fakeServer.js";

function frame(stream: number, text: string): Buffer {
    const payload = Buffer.from(text);
    const header = Buffer.alloc(8);
    header[0] = stream;
    header.writeUInt32BE(payload.length, 4);
    return Buffer.concat([header, payload]);
}

let fakeDocker: FakeServer;
let docker: typeof import("../services/docker.service.js");

beforeAll(async () => {
    fakeDocker = await startFakeServer((req, _body, res) => {
        if (req.url?.startsWith("/containers/json")) {
            sendJson(res, [{ Id: "abc123", Names: ["/hermes-db"], Image: "postgres:17", State: "running", Status: "Up 2 hours" }]);
            return;
        }
        res.end(Buffer.concat([frame(1, "ready\n"), frame(2, "warning: disk\n")]));
    });
    process.env.DOCKER_PROXY_URL = fakeDocker.url;
    docker = await import("../services/docker.service.js");
});

afterAll(() => fakeDocker.close());

describe("demuxDockerLogs", () => {
    it("retire les en-têtes de 8 octets des flux stdout/stderr", () => {
        expect(docker.demuxDockerLogs(Buffer.concat([frame(1, "a\n"), frame(2, "b\n")]))).toBe("a\nb\n");
    });

    it("laisse tel quel un flux brut (conteneur avec TTY)", () => {
        expect(docker.demuxDockerLogs(Buffer.from("plain log\n"))).toBe("plain log\n");
    });
});

describe("API Docker via le proxy", () => {
    it("liste les conteneurs sans le / initial des noms", async () => {
        expect(await docker.listContainers()).toEqual([
            { name: "hermes-db", image: "postgres:17", state: "running", status: "Up 2 hours" },
        ]);
    });

    it("lit les logs d'un conteneur existant", async () => {
        expect(await docker.getContainerLogs("hermes-db")).toEqual({
            container: "hermes-db",
            logs: "ready\nwarning: disk\n",
        });
    });

    it("refuse un nom de conteneur absent de la liste", async () => {
        await expect(docker.getContainerLogs("../../etc")).rejects.toThrow("Conteneur inconnu");
        expect(fakeDocker.requests.some((r) => r.url.includes("etc"))).toBe(false);
    });
});
