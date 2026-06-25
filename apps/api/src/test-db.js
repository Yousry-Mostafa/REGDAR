const net = require('net');
const client = net.createConnection({ port: 5432, host: '172.21.247.204' }, () => {
  console.log('Connected to port 5432!');
  client.end();
});
client.on('error', (err) => {
  console.error('Connection failed:', err.message);
});
