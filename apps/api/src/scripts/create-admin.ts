/**
 * Create (or reset) the admin account. Asks for the password in the terminal so it never
 * appears in shell history or chat.
 *   pnpm --filter @kuchbhi/api admin:create
 */
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { hashSecret } from '../auth/crypto';
import { loadEnv } from '../config/env';
import { connectDb, disconnectDb } from '../db/connection';
import { Profile, User } from '../db/models';

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    stdout.write(question);
    let value = '';
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') {
          stdin.setRawMode?.(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (c === '\u0003') process.exit(130); // Ctrl+C
        if (c === '\u007f' || c === '\b') value = value.slice(0, -1);
        else value += c;
      }
    };
    stdin.on('data', onData);
  });
}

const env = loadEnv();
const rl = createInterface({ input: stdin, output: stdout });
const email = (await rl.question('Admin email: ')).trim().toLowerCase();
const name = (await rl.question('Your name: ')).trim() || 'Admin';
rl.close();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error('That does not look like an email.');
  process.exit(1);
}
const password = await askHidden('Password (min 8 chars, hidden): ');
const confirm = await askHidden('Repeat password: ');
if (password.length < 8 || password !== confirm) {
  console.error(password !== confirm ? 'Passwords do not match.' : 'Password is too short.');
  process.exit(1);
}

await connectDb(env.MONGODB_URI);
const passwordHash = await hashSecret(password);
const existing = await User.findOne({ email });
if (existing) {
  await User.updateOne(
    { _id: existing._id },
    { passwordHash, role: 'ADMIN', adultConfirmed: true, disabled: false, name },
  );
  console.log(`Updated ${email}: now an admin with the new password.`);
} else {
  const user = await User.create({
    email,
    name,
    passwordHash,
    role: 'ADMIN',
    adultConfirmed: true,
  });
  await Profile.create({ userId: user._id, name: name.split(' ')[0] ?? name, avatar: 'avatar-1' });
  console.log(`Created admin ${email} with a profile "${name.split(' ')[0]}".`);
}
await disconnectDb();
