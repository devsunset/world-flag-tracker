const { MongoClient } = require('mongodb');
const fs = require('node:fs');
const path = require('node:path');

function loadLocalEnvironment() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const separator = line.indexOf('=');
    if (separator < 1 || line.trimStart().startsWith('#')) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadLocalEnvironment();

async function stopMongoDB() {
  if (!process.env.MONGODB_SHUTDOWN_URI) {
    console.error('MONGODB_SHUTDOWN_URI가 server/.env에 설정되지 않았습니다.');
    process.exitCode = 1;
    return;
  }
  const client = new MongoClient(process.env.MONGODB_SHUTDOWN_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await client.connect();
    await client.db('admin').command({ shutdown: 1 });
    console.log('MongoDB stopped cleanly.');
  } catch (error) {
    if (error.code === 'ECONNRESET' || error.code === 'ECONNREFUSED' || error.name === 'MongoNetworkError') {
      console.log('MongoDB stopped cleanly.');
      return;
    }
    console.error(`MongoDB shutdown failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await client.close().catch(() => {});
  }
}

stopMongoDB();
