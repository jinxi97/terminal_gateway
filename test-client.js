const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
require('dotenv').config(); 

// 1. CONFIGURATION
// This matches the VM you just successfully SSH'd into
const TARGET_IP = '34.57.44.79'; 
const USERNAME = 'claw'; 
const GATEWAY_URL = 'ws://localhost:8080';

// 2. SIMULATE NEXT.JS: Generate a valid token
// We sign it with the same secret your server.js uses
const token = jwt.sign(
  { 
    targetIp: TARGET_IP, 
    username: USERNAME 
  },
  process.env.JWT_SECRET, // Make sure this matches your .env file!
  { expiresIn: '1m' }
);

console.log('🎫 Generated Test Token:', token);

// 3. SIMULATE BROWSER: Connect to the Gateway
const ws = new WebSocket(`${GATEWAY_URL}?token=${token}`);

ws.on('open', () => {
  console.log('✅ Connected to Gateway!');
  
  // Send a simple command: "whoami" and "ls -la"
  // We mimic xterm.js by sending it as a JSON 'data' event
  // \r simulates pressing "Enter"
  const command = JSON.stringify({ type: 'data', data: 'whoami && ls -la\r' });
  ws.send(command);
});

ws.on('message', (data) => {
  // Print what the VM sends back (stdout)
  process.stdout.write(data.toString());
});

ws.on('close', () => console.log('❌ Connection closed'));
ws.on('error', (err) => console.error('Error:', err.message));