import { execFileSync } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import { createRequire } from "node:module";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");
const sslRequest = 80877103;

/** The site's Prisma client on an empty, disposable Postgres that has every table in schema.prisma. */
export async function siteDatabase() {
  const unused = "postgres://unused";
  const schema = execFileSync(process.execPath,
    [prismaCli, "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"],
    { encoding: "utf8", env: { ...process.env, DATABASE_URL: unused, DIRECT_URL: unused }, stdio: ["ignore", "pipe", "pipe"] });
  const postgres = new PGlite();
  await postgres.exec(schema);

  const server = createServer(socket => {
    socket.on("data", async data => {
      if (data.length === 8 && data.readInt32BE(4) === sslRequest) return socket.write("N");
      socket.write(await postgres.execProtocolRaw(new Uint8Array(data)));
    });
  });
  await new Promise<void>(ready => server.listen(0, "127.0.0.1", ready));
  // PGlite has a single session, so a second connection would join the first one's transaction.
  const adapter = new PrismaPg({ host: "127.0.0.1", port: (server.address() as AddressInfo).port, user: "postgres", max: 1 });
  const prisma = new PrismaClient({ adapter });
  return {
    prisma,
    async close() {
      await prisma.$disconnect();
      server.close();
      await postgres.close();
    },
  };
}
