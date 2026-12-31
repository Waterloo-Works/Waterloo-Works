import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { Duplex } from "node:stream";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");

// pg talks to PGlite in memory. A port can be refused, and a network can cut a batch of messages in two, which PGlite
// answers as two. pg corks each batch, so writev always gets a whole one.
class PGliteStream extends Duplex {
  constructor(postgres: PGlite) {
    const answer = (data: Uint8Array, done: (error?: Error) => void) => {
      postgres.execProtocolRaw(data).then(reply => { this.push(reply); done(); }, done);
    };
    super({
      read() {},
      write: (chunk, _encoding, done) => answer(new Uint8Array(chunk), done),
      writev: (chunks, done) => answer(new Uint8Array(Buffer.concat(chunks.map(({ chunk }) => chunk))), done),
    });
  }
  // What pg calls on a socket.
  connect() { process.nextTick(() => this.emit("connect")); }
  setNoDelay() {}
  setKeepAlive() {}
  ref() {}
  unref() {}
}

/** The site's Prisma client on an empty, disposable Postgres that has every table in schema.prisma. */
export async function siteDatabase() {
  const unused = "postgres://unused";
  const schema = execFileSync(process.execPath,
    [prismaCli, "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"],
    { encoding: "utf8", env: { ...process.env, DATABASE_URL: unused, DIRECT_URL: unused }, stdio: ["ignore", "pipe", "pipe"] });
  const postgres = new PGlite();
  await postgres.exec(schema);

  // PGlite has a single session, so a second connection would join the first one's transaction.
  const adapter = new PrismaPg({ user: "postgres", max: 1, stream: () => new PGliteStream(postgres) });
  const prisma = new PrismaClient({ adapter });
  return {
    prisma,
    async close() {
      await prisma.$disconnect();
      await postgres.close();
    },
  };
}
