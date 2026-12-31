import { execFile } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const root = fileURLToPath(new URL("../../", import.meta.url));

/** The site's Prisma client over a disposable database with every table in prisma/schema.prisma. */
export async function openTestDatabase() {
  const prismaCli = join(root, "node_modules/prisma/build/index.js");
  const { stdout: schema } = await promisify(execFile)(process.execPath,
    [prismaCli, "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"], { cwd: root });
  const db = new PGlite();
  await db.exec(schema);
  const { port, close } = await listen(db);
  const adapter = new PrismaPg({ connectionString: `postgresql://postgres@127.0.0.1:${port}/postgres`, max: 1 });
  const prisma = new PrismaClient({ adapter });
  return {
    prisma, port,
    close: async () => {
      await prisma.$disconnect();
      await close();
      await db.close();
    },
  };
}

// PGlite runs inside this process and has no port, while Prisma's adapter needs one. This passes whole Postgres
// messages between them. PGlite is one session, so connections must take turns.
async function listen(db: PGlite) {
  const server = createServer(socket => {
    let pending: Buffer = Buffer.alloc(0);
    let started = false;
    let work = Promise.resolve();
    socket.on("error", () => {});
    socket.on("data", chunk => {
      pending = Buffer.concat([pending, chunk]);
      if (!started) {
        if (pending.length < 4 || pending.length < pending.readInt32BE(0)) return;
        pending = pending.subarray(pending.readInt32BE(0));
        started = true;
        // AuthenticationOk, then ReadyForQuery.
        socket.write(Buffer.from([82, 0, 0, 0, 8, 0, 0, 0, 0, 90, 0, 0, 0, 5, 73]));
      }
      let end = 0;
      while (pending.length >= end + 5 && pending.length >= end + 1 + pending.readInt32BE(end + 1)) {
        end += 1 + pending.readInt32BE(end + 1);
      }
      if (!end) return;
      const messages = pending.subarray(0, end);
      pending = pending.subarray(end);
      if (messages[0] === "X".charCodeAt(0)) return void socket.end();
      work = work.then(async () => void socket.write(await db.execProtocolRaw(messages)));
    });
  });
  await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
  return {
    port: (server.address() as AddressInfo).port,
    close: () => new Promise<void>(done => server.close(() => done())),
  };
}
