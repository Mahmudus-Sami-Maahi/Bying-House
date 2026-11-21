/**
 * Creates an admin user from the command line (design §6.4: there is no
 * sign-up page). Use it once for the first Owner; after that, Owners create
 * other admins in the admin panel.
 *
 *   npm run admin:create -- --email you@company.com --name "Your Name" [--role OWNER]
 *   (container) node dist/scripts/admin-create.js --email ... --name ...
 *
 * The password is never a command-line argument (it would land in the shell
 * history and process list). It is asked for twice, hidden, or read from
 * standard input when piped:  printf '%s\n' "$PASSWORD" | npm run admin:create -- ...
 */
import '../config/load-env.js'; // must stay first
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { readDatabaseUrl } from '../config/validate-env.js';
import { createScriptPrismaClient } from '../database/db-client.js';
import { seedReferenceData } from '../database/seed/reference-seed.js';
import { emailField } from '../modules/auth/auth.schemas.js';
import { hashPassword } from '../modules/auth/password-hasher.js';
import { checkPassword } from '../modules/auth/password-policy.js';

const USAGE = 'Usage: admin:create --email <email> --name "<name>" [--role OWNER|EDITOR|SALES]';

let values: Record<string, string | boolean | undefined>;
try {
  ({ values } = parseArgs({
    options: {
      email: { type: 'string' },
      name: { type: 'string' },
      role: { type: 'string', default: 'OWNER' },
    },
    strict: true,
  }));
} catch (error) {
  // e.g. --password: refused on purpose, the password is read from the prompt or stdin.
  console.error(`${(error as Error).message}\n${USAGE}\nThe password is asked for separately (never as an argument).`);
  process.exit(1);
}

const args = z
  .object({
    email: emailField,
    name: z.string().trim().min(1).max(120),
    role: z.string().regex(/^[A-Z][A-Z_]*$/),
  })
  .safeParse(values);
if (!args.success) {
  console.error(`${USAGE}\n${z.prettifyError(args.error)}`);
  process.exit(1);
}
const { email, name, role: roleKey } = args.data;

const password = await readPassword();
const problems = checkPassword(password, { email });
if (problems.length > 0) {
  console.error(`Password rejected:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}

const prisma = createScriptPrismaClient(readDatabaseUrl(process.env));
try {
  await seedReferenceData(prisma); // roles must exist
  const role = await prisma.role.findUnique({ where: { key: roleKey } });
  if (!role) throw new Error(`Role ${roleKey} does not exist.`);
  if (await prisma.adminUser.findUnique({ where: { email } })) {
    console.error(`An admin account with email ${email} already exists. Nothing was changed.`);
    process.exitCode = 2;
  } else {
    const passwordHash = await hashPassword(password);
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.adminUser.create({
        data: {
          email,
          name,
          roleId: role.id,
          passwordHash,
          passwordChangedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          action: 'admin_user.create',
          entityType: 'admin_user',
          entityId: created.id,
          changes: { email, name, role: role.key, source: 'cli' },
        },
      });
      return created;
    });
    console.log(`Created ${role.name} account for ${user.email} (id ${user.id}).`);
  }
} finally {
  await prisma.$disconnect();
}

async function readPassword(): Promise<string> {
  if (!process.stdin.isTTY) {
    // Piped: first line of standard input.
    let input = '';
    for await (const chunk of process.stdin) input += String(chunk);
    return input.split(/\r?\n/)[0] ?? '';
  }
  const first = await promptHidden('Password (12+ characters): ');
  const second = await promptHidden('Repeat password: ');
  if (first !== second) {
    console.error('The passwords do not match.');
    process.exit(1);
  }
  return first;
}

function promptHidden(question: string): Promise<string> {
  process.stdout.write(question);
  let muted = true;
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (!muted) process.stdout.write(chunk);
      callback();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    rl.question('', (answer) => {
      muted = false;
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}
