import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(frontendDir, '..');
const backendDir = path.join(projectDir, 'backend');
const pythonCandidates = [
  path.join(projectDir, '.venv', 'Scripts', 'python.exe'),
  process.env.VIRTUAL_ENV && path.join(process.env.VIRTUAL_ENV, 'Scripts', 'python.exe'),
].filter(Boolean);
const python = pythonCandidates.find(existsSync) || 'python';
const viteCli = path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js');

let backendProcess;
let frontendProcess;
let stopping = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function backendIsReady() {
  try {
    const response = await fetch('http://127.0.0.1:8001/api/health/', {
      signal: AbortSignal.timeout(1000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function frontendPortIsInUse(host) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port: 5174 });
    socket.setTimeout(1000);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(false));
  });
}

async function frontendIsAlreadyListening() {
  return (await frontendPortIsInUse('127.0.0.1')) || (await frontendPortIsInUse('::1'));
}

function runOnce(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { ...options, stdio: 'inherit' });
    child.once('error', reject);
    child.once('close', (code) => resolve(code ?? 1));
  });
}

function stopServices(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  frontendProcess?.kill();
  backendProcess?.kill();
}

function waitForShutdown() {
  return new Promise((resolve) => {
    const shutdown = () => {
      stopServices(130);
      resolve();
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
    backendProcess?.once('close', resolve);
  });
}

process.on('SIGINT', () => stopServices(130));
process.on('SIGTERM', () => stopServices(143));

async function start() {
  if (!existsSync(viteCli)) {
    throw new Error('Frontend dependencies are missing. Run npm install in the frontend folder.');
  }

  if (await backendIsReady()) {
    console.log('Django is already responding at http://127.0.0.1:8001.');
  } else {
    console.log('Applying database migrations...');
    const migrationExitCode = await runOnce(python, ['manage.py', 'migrate', '--noinput'], {
      cwd: backendDir,
    });
    if (migrationExitCode !== 0) {
      throw new Error(`Database migrations failed (exit ${migrationExitCode}).`);
    }

    console.log('Starting Django at http://127.0.0.1:8001...');
    backendProcess = spawn(python, ['manage.py', 'runserver', '127.0.0.1:8001'], {
      cwd: backendDir,
      stdio: 'inherit',
    });
    backendProcess.once('error', (error) => {
      console.error(`Could not start Django: ${error.message}`);
      stopServices(1);
    });
    backendProcess.once('close', (code) => {
      if (!stopping) {
        console.error(`Django stopped (exit ${code ?? 1}).`);
        stopServices(code ?? 1);
      }
    });

    let ready = false;
    for (let attempt = 0; attempt < 90 && !stopping; attempt += 1) {
      if (await backendIsReady()) {
        ready = true;
        break;
      }
      if (backendProcess.exitCode !== null) break;
      await sleep(1000);
    }
    if (!ready) {
      stopServices(1);
      throw new Error('Django did not become ready. Check the backend error above.');
    }
  }

  if (stopping) return;
  if (await frontendIsAlreadyListening()) {
    console.log('Vite is already serving http://localhost:5174.');
    console.log('Both services are ready. Keep this terminal open; press Ctrl+C to stop Django.');
    await waitForShutdown();
    return;
  }

  console.log('Starting frontend at http://localhost:5174...');
  frontendProcess = spawn(process.execPath, [viteCli, '--host', 'localhost', '--port', '5174'], {
    cwd: frontendDir,
    stdio: 'inherit',
  });
  frontendProcess.once('error', (error) => {
    console.error(`Could not start Vite: ${error.message}`);
    stopServices(1);
  });
  frontendProcess.once('close', (code) => stopServices(code ?? 0));
}

start().catch((error) => {
  console.error(error.message);
  stopServices(1);
});
