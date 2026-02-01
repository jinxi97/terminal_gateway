require('dotenv').config();
const { WebSocketServer } = require('ws');
const { Client } = require('ssh2');
const jwt = require('jsonwebtoken');
const url = require('url');

const PORT = process.env.PORT || 8080;
const JWT_SECRET = process.env.JWT_SECRET; // Must match your Next.js secret
const SSH_PRIVATE_KEY_RAW = process.env.SSH_PRIVATE_KEY;
if (!JWT_SECRET) {
  throw new Error('Missing env var: JWT_SECRET');
}
if (!SSH_PRIVATE_KEY_RAW) {
  throw new Error('Missing env var: SSH_PRIVATE_KEY');
}
const SSH_PRIVATE_KEY = SSH_PRIVATE_KEY_RAW.replace(/\\n/g, '\n'); // Handle newlines in env vars

const wss = new WebSocketServer({ port: PORT });

// Heartbeat to keep connections alive (prevents load balancer timeouts)
function heartbeat() {
  this.isAlive = true;
}

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.on('pong', heartbeat);

  const parameters = url.parse(req.url, true).query;
  const token = parameters.token;

  // 1. SECURITY: Validate Token
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    console.error('❌ Invalid Token:', err.message);
    ws.send(JSON.stringify({ type: 'error', data: 'Unauthorized' }));
    ws.close();
    return;
  }

  const { targetIp, username } = decoded;
  console.log(`🔌 Connecting ${username} to VM ${targetIp}...`);

  const sshClient = new Client();

  // 2. SSH Connection Logic
  sshClient.on('ready', () => {
    sshClient.shell((err, stream) => {
      if (err) {
        ws.send(JSON.stringify({ type: 'error', data: 'SSH Shell Error' }));
        return ws.close();
      }

      // Bi-directional Piping
      
      // VM Output -> Browser
      stream.on('data', (data) => ws.send(data.toString('utf-8')));
      
      // Browser Input -> VM
      ws.on('message', (msg) => {
        try {
          const message = JSON.parse(msg);
          if (message.type === 'data') {
            stream.write(message.data);
          } else if (message.type === 'resize') {
            stream.setWindow(message.rows, message.cols, 0, 0);
          } else if (message.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong' })); // Application level ping
          }
        } catch (e) {
          // Ignore malformed JSON
        }
      });

      // Cleanup
      const cleanup = () => {
        if (sshClient) sshClient.end();
        if (ws.readyState === ws.OPEN) ws.close();
      };

      stream.on('close', cleanup);
      ws.on('close', cleanup);
    });
  });

  sshClient.on('error', (err) => {
    console.error(`SSH Error on ${targetIp}:`, err.message);
    ws.close();
  });

  // Connect to the specific User VM
  sshClient.connect({
    host: targetIp,
    port: 22,
    username: 'claw',
    privateKey: SSH_PRIVATE_KEY,
    passphrase: process.env.SSH_PASSPHRASE,
    readyTimeout: 10000,
  });
});

// Global Heartbeat Interval (Every 30s)
const interval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  });
}, 30000);

wss.on('close', () => clearInterval(interval));

console.log(`🚀 Secure Terminal Gateway running on port ${PORT}`);