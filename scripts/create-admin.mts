import { randomInt } from "node:crypto";
import readline from "node:readline";
import { Setup_model } from "../src/modules/setup/Setup_model";

function arg(name: string): string {
  const prefix = `--${name}=`;
  const direct = process.argv.find((entry) => entry.startsWith(prefix));
  if (direct) return direct.slice(prefix.length);
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0) return process.argv[index + 1] ?? "";
  return "";
}

function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function askHidden(label: string): Promise<string> {
  if (!process.stdin.isTTY) {
    return Promise.reject(
      new Error("No terminal is available. Use --generate, --password-env or --password."),
    );
  }
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    (rl as unknown as { _writeToOutput: (value: string) => void })._writeToOutput = () => {};
    process.stdout.write(label);
    rl.question("", (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    rl.on("SIGINT", () => {
      rl.close();
      process.stdout.write("\n");
      reject(new Error("Cancelled."));
    });
  });
}

function makePassword(length = 24): string {
  const alphabet =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*()-_=+";
  let value = "";
  for (let index = 0; index < length; index += 1) {
    value += alphabet[randomInt(alphabet.length)];
  }
  return value;
}

const resetIdentifier = arg("reset");

// ---------------------------------------------------------------------------
// Recover an existing administrator password.
// ---------------------------------------------------------------------------
if (resetIdentifier) {
  const model = new Setup_model("setup");
  const initialized = await model.initialize_database();
  if (!initialized.ok) {
    console.error(initialized.message ?? "Database initialization failed.");
    process.exit(1);
  }

  let password = arg("password");
  if (password) {
    console.warn(
      "Warning: passwords passed on the command line can end up in shell history.",
    );
  }
  const passwordEnv = arg("password-env");
  if (!password && passwordEnv) {
    password = process.env[passwordEnv] ?? "";
  }
  if (!password) {
    password = process.env.ETER_ADMIN_PASSWORD ?? process.env.ET_ADMIN_PASSWORD ?? "";
  }

  let generated = false;
  if (flag("generate")) {
    password = makePassword();
    generated = true;
  }

  if (!password) {
    if (!process.stdin.isTTY) {
      console.error(
        "No terminal is available. Use --generate, --password-env <NAME> or --password <value>.",
      );
      process.exit(1);
    }
    try {
      password = await askHidden("New password: ");
      const confirm = await askHidden("Confirm password: ");
      if (password !== confirm) {
        console.error("Passwords do not match.");
        process.exit(1);
      }
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  }

  if (password.length < 12) {
    console.error("The password must be at least 12 characters long.");
    process.exit(1);
  }
  if (password.length > 200) {
    console.error("The password must be at most 200 characters long.");
    process.exit(1);
  }

  const result = await model.reset_admin_account({
    identifier: resetIdentifier,
    password,
  });
  if (!result.ok) {
    console.error(result.message ?? "The administrator could not be found.");
    process.exit(1);
  }

  if (generated) {
    console.log(`Generated password for '${result.username}': ${password}`);
    console.log("Copy it now; it is shown exactly once.");
  }
  console.log(`Password reset for administrator '${result.username}'.`);
  console.log("Existing sessions were revoked.");
  console.log("Sign in at /login/login/et-admin");
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Create the first administrator (existing behaviour).
// ---------------------------------------------------------------------------
const username = arg("username") || process.env.ET_ADMIN_USERNAME || "";
const email = arg("email") || process.env.ET_ADMIN_EMAIL || "";
const password =
  arg("password") || process.env.ET_ADMIN_PASSWORD || process.env.ETER_ADMIN_PASSWORD || "";

if (!username || !email || !password) {
  console.error(
    "Usage: npm run admin:create -- --username admin --email admin@example.com --password 'at-least-8-characters'",
  );
  console.error(
    "Recover a forgotten password: npm run admin:reset -- admin",
  );
  console.error(
    "You can also set ET_ADMIN_USERNAME, ET_ADMIN_EMAIL and ET_ADMIN_PASSWORD.",
  );
  process.exit(1);
}

const model = new Setup_model("setup");
const initialized = await model.initialize_database();
if (!initialized.ok) {
  console.error(initialized.message ?? "Database initialization failed.");
  process.exit(1);
}
const result = await model.create_admin_account({
  username,
  email,
  password,
});
if (!result.ok) {
  console.error(result.message ?? JSON.stringify(result.errors ?? {}, null, 2));
  process.exit(1);
}
const finalized = model.finalize(username);
if (!finalized.ok) {
  console.error(finalized.message ?? "Could not write the setup marker.");
  process.exit(1);
}
console.log(`Administrator '${username}' created.`);
console.log("Sign in at /login/login/et-admin");
