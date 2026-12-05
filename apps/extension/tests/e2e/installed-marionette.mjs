import net from 'node:net';

// Playwright's evaluate/trace/close APIs do not all have native timeouts.
// A timed-out await is a failure, never a substitute result or a skipped case.
export async function withDeadline(operation, timeoutMs, action, { journal, signal, onTimeout } = {}) {
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) throw new TypeError(`Invalid deadline for ${operation}: ${timeoutMs}`);
  const started = Date.now();
  const step = { operation, timeoutMs, status: 'running', startedAt: new Date(started).toISOString() };
  journal?.push(step);
  let timer;
  let abort;
  let expired = false;
  try {
    if (signal?.aborted) throw signal.reason || new Error(`${operation} aborted`);
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        expired = true;
        const error = new Error(`Installed extension deadline exceeded: ${operation} (${timeoutMs} ms)`);
        error.name = 'InstalledDeadlineError';
        error.code = 'INSTALLED_EXTENSION_DEADLINE';
        error.details = { operation, timeoutMs };
        try { onTimeout?.(error); } catch (abortError) { error.abortError = String(abortError); }
        reject(error);
      }, timeoutMs);
      if (signal) {
        abort = () => reject(signal.reason || new Error(`${operation} aborted`));
        signal.addEventListener('abort', abort, { once: true });
      }
    });
    const value = await Promise.race([Promise.resolve().then(() => {
      if (signal?.aborted) throw signal.reason || new Error(`${operation} aborted`);
      return action();
    }), deadline]);
    step.status = 'passed';
    return value;
  } catch (error) {
    step.status = expired ? 'timed-out' : signal?.aborted ? 'aborted' : 'failed';
    step.error = { name: error.name, message: error.message, code: error.code, details: error.details };
    throw error;
  } finally {
    clearTimeout(timer);
    if (abort) signal.removeEventListener('abort', abort);
    step.durationMs = Date.now() - started;
  }
}

// Native Gecko automation, not a WebExtension API mock. Reference protocol:
// https://firefox-source-docs.mozilla.org/testing/marionette/Protocol.html
// https://searchfox.org/firefox-main/source/testing/marionette/client/marionette_driver/transport.py
export class Marionette {
  constructor(socket, timeout = 15_000) {
    this.socket = socket;
    this.timeout = timeout;
    this.buffer = Buffer.alloc(0);
    this.sequence = 0;
    this.pending = new Map();
    this.hello = new Promise((resolve, reject) => {
      this.resolveHello = resolve;
      this.rejectHello = reject;
    });
    this.helloTimer = setTimeout(() => this.fail(new Error('Marionette greeting timed out')), timeout);
    socket.on('data', chunk => this.receive(chunk));
    socket.on('error', error => this.fail(error));
    socket.on('close', () => this.fail(new Error('Marionette connection closed')));
  }

  static async connect(port, timeout = 15_000) {
    const deadline = Date.now() + timeout;
    let lastError;
    while (Date.now() < deadline) {
      const socket = net.createConnection({ host: '127.0.0.1', port });
      const client = new Marionette(socket, Math.min(timeout, deadline - Date.now()));
      try {
        const hello = await client.hello;
        if (hello.applicationType !== 'gecko' || hello.marionetteProtocol < 3) {
          throw new Error(`Unsupported native Marionette greeting: ${JSON.stringify(hello)}`);
        }
        client.timeout = timeout;
        return client;
      } catch (error) {
        client.close();
        lastError = error;
        if (error.code !== 'ECONNREFUSED') throw error;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    throw new Error(`Native Firefox Marionette unavailable at 127.0.0.1:${port}: ${lastError?.message}`);
  }

  fail(error) {
    clearTimeout(this.helloTimer);
    this.rejectHello(error);
    for (const { reject, timer } of this.pending.values()) {
      clearTimeout(timer);
      reject(error);
    }
    this.pending.clear();
    if (!this.socket.destroyed) this.socket.destroy();
  }

  receive(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    try {
      while (this.buffer.length) {
        const colon = this.buffer.indexOf(58);
        if (colon < 0) {
          if (this.buffer.length > 10) throw new Error('Invalid Marionette length prefix');
          break;
        }
        const prefix = this.buffer.subarray(0, colon).toString('ascii');
        if (!/^\d{1,10}$/.test(prefix)) throw new Error('Invalid Marionette length prefix');
        const length = Number(prefix);
        if (length <= 0 || length > 16 * 1024 * 1024) throw new Error('Invalid Marionette packet size');
        if (this.buffer.length < colon + 1 + length) break;
        const message = JSON.parse(this.buffer.subarray(colon + 1, colon + 1 + length).toString('utf8'));
        this.buffer = this.buffer.subarray(colon + 1 + length);
        if (!Array.isArray(message)) {
          clearTimeout(this.helloTimer);
          this.resolveHello(message);
          continue;
        }
        if (message[0] !== 1) throw new Error('Unexpected Marionette message type');
        const request = this.pending.get(message[1]);
        if (!request) continue;
        this.pending.delete(message[1]);
        clearTimeout(request.timer);
        if (message[2]) {
          const error = new Error(`${request.command}: ${message[2].error}: ${message[2].message}`);
          error.details = message[2];
          request.reject(error);
        } else request.resolve(message[3]);
      }
    } catch (error) {
      this.fail(error);
    }
  }

  command(command, parameters = {}) {
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Native Firefox capability timed out: ${command}`));
      }, this.timeout);
      this.pending.set(id, { resolve, reject, timer, command });
      const body = Buffer.from(JSON.stringify([0, id, command, parameters]));
      this.socket.write(Buffer.concat([Buffer.from(`${body.length}:`), body]), error => {
        if (error) this.fail(error);
      });
    });
  }

  async script(script, args = [], async = false) {
    const response = await this.command(async ? 'WebDriver:ExecuteAsyncScript' : 'WebDriver:ExecuteScript', {
      script, args, newSandbox: true, sandbox: 'default',
      filename: 'installed-extension-native-loader.mjs', line: 1,
    });
    return response?.value;
  }

  close() {
    this.socket.destroy();
  }
}

export async function reservePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}
