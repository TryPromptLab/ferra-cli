import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync, chmodSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import fetch from 'node-fetch';

const CREDENTIALS_DIR = join(homedir(), '.ferra');
const CREDENTIALS_FILE = join(CREDENTIALS_DIR, 'credentials.json');

export const DEFAULT_API_URL = 'https://tryferra.co/api';

interface StoredCredentials {
  accessToken: string;
  apiUrl: string;
  organizationId?: string;
}

export function loadCredentials(): StoredCredentials | null {
  try {
    if (!existsSync(CREDENTIALS_FILE)) return null;
    const data = JSON.parse(readFileSync(CREDENTIALS_FILE, 'utf-8'));
    if (!data.accessToken) return null;
    return data;
  } catch {
    return null;
  }
}

function saveCredentials(credentials: StoredCredentials): void {
  if (!existsSync(CREDENTIALS_DIR)) {
    mkdirSync(CREDENTIALS_DIR, { recursive: true, mode: 0o700 });
  }
  writeFileSync(CREDENTIALS_FILE, JSON.stringify(credentials, null, 2), { encoding: 'utf-8', mode: 0o600 });
  // Ensure permissions even if file already existed
  chmodSync(CREDENTIALS_FILE, 0o600);
}

function deleteCredentials(): void {
  if (existsSync(CREDENTIALS_FILE)) {
    unlinkSync(CREDENTIALS_FILE);
  }
}

// Reads a line from the terminal without echoing it (for the API key)
function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    if (!stdin.isTTY) {
      let data = '';
      stdin.setEncoding('utf-8');
      stdin.on('data', (chunk) => (data += chunk));
      stdin.on('end', () => resolve(data.trim()));
      return;
    }
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf-8');
    const onData = (char: string) => {
      if (char === '\r' || char === '\n' || char === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(value.trim());
      } else if (char === '\u0003') {
        process.stdout.write('\n');
        process.exit(1);
      } else if (char === '\u007f' || char === '\b') {
        value = value.slice(0, -1);
      } else {
        value += char;
      }
    };
    stdin.on('data', onData);
  });
}

async function countIntegrations(apiUrl: string, apiKey: string) {
  const response = await fetch(`${apiUrl}/public/v1/integrations`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: apiKey },
  });
  if (!response.ok) {
    return { ok: false as const, status: response.status };
  }
  const integrations = (await response.json()) as any[];
  return { ok: true as const, count: integrations.length };
}

export async function authLogin(argv: any) {
  const apiUrl = (
    argv.apiUrl || process.env.FERRA_API_URL || DEFAULT_API_URL
  ).replace(/\/+$/, '');

  console.log('🔐 Log in to Ferra\n');
  console.log('  Copy your API key from Ferra: Settings > Agents / Dev > API Key\n');

  const apiKey = (argv.key as string) || (await askHidden('  API key: '));
  if (!apiKey) {
    console.error('❌ No API key entered.');
    process.exit(1);
  }

  try {
    const result = await countIntegrations(apiUrl, apiKey);
    if (!result.ok) {
      console.error(
        result.status === 401 || result.status === 403
          ? '❌ This API key is not valid. Copy it again from Settings > Agents / Dev.'
          : `❌ Could not check the key (HTTP ${result.status}).`
      );
      process.exit(1);
    }
    saveCredentials({ accessToken: apiKey, apiUrl });
    console.log(`✅ Logged in. ${result.count} channel(s) connected.`);
    console.log(`📁 Saved to ${CREDENTIALS_FILE}`);
  } catch (error: any) {
    console.error(`❌ Could not reach Ferra at ${apiUrl}: ${error.message}`);
    process.exit(1);
  }
}

export async function authLogout() {
  const creds = loadCredentials();
  if (!creds) {
    console.log('ℹ️  No stored credentials found.');
    return;
  }

  deleteCredentials();
  console.log('✅ Credentials removed.');
}

export async function authStatus() {
  const envKey = process.env.FERRA_API_KEY;
  const creds = loadCredentials();

  let apiKey: string | undefined;
  let apiUrl: string;

  if (creds) {
    console.log('🔐 Authentication method: saved login');
    console.log(`📡 API URL: ${creds.apiUrl}`);
    console.log(`🔑 Token: ${creds.accessToken.substring(0, 8)}...`);
    if (creds.organizationId) {
      console.log(`🏢 Organization: ${creds.organizationId}`);
    }
    console.log(`📁 Credentials file: ${CREDENTIALS_FILE}`);
    apiKey = creds.accessToken;
    apiUrl = creds.apiUrl;
  } else if (envKey) {
    console.log('🔑 Authentication method: API Key (environment variable)');
    console.log(`🔑 Key: ${envKey.substring(0, 8)}...`);
    apiKey = envKey;
    apiUrl = process.env.FERRA_API_URL || DEFAULT_API_URL;
  } else {
    console.log('❌ Not authenticated.');
    console.log('\nOptions:');
    console.log('  1. Log in: ferra auth:login');
    console.log('  2. API Key: export FERRA_API_KEY=your_api_key');
    return;
  }

  // Verify credentials by calling the integrations endpoint
  console.log('\n🔄 Verifying credentials...');
  try {
    const result = await countIntegrations(apiUrl, apiKey!);
    if (result.ok) {
      console.log(`✅ Credentials are valid. ${result.count} channel(s) connected.`);
    } else if (result.status === 401 || result.status === 403) {
      console.log('❌ Credentials are expired or invalid. Please re-authenticate.');
      if (creds) {
        console.log('   Run: ferra auth:login');
      } else {
        console.log('   Update your FERRA_API_KEY environment variable.');
      }
    } else {
      console.log(`⚠️  Could not verify credentials (HTTP ${result.status}).`);
    }
  } catch (error: any) {
    console.log(`⚠️  Could not reach API to verify credentials: ${error.message}`);
  }
}
