#!/usr/bin/env node

/**
 * Test script to verify API keys are working
 * Run with: node scripts/test-api-keys.js
 */

const https = require('https');
const fs = require('fs');

// Load environment variables
if (fs.existsSync('.env.local')) process.loadEnvFile('.env.local');
else if (fs.existsSync('.env')) process.loadEnvFile('.env');

const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  reset: '\x1b[0m',
  bold: '\x1b[1m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function makeRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, data: parsed });
        } catch {
          resolve({ status: res.statusCode, data: data });
        }
      });
    });

    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

async function testGeminiKey() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    log('❌ GEMINI_API_KEY not configured', 'red');
    return false;
  }

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models`;
    const response = await makeRequest(url, { headers: { 'x-goog-api-key': key } });

    if (response.status === 200) {
      log('✅ Gemini API key is valid', 'green');
      return true;
    } else {
      log(`❌ Gemini API key failed: ${response.status}`, 'red');
      return false;
    }
  } catch (error) {
    log(`❌ Gemini API test failed: ${error.message}`, 'red');
    return false;
  }
}

async function testPollinationsKey() {
  const key = process.env.OPEN_PROVIDER_API_KEY;
  if (!key) {
    log('❌ OPEN_PROVIDER_API_KEY not configured', 'red');
    return false;
  }

  try {
    const url = `https://text.pollinations.ai/openai`;
    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        messages: [{ role: 'user', content: 'Hello' }],
        model: 'openai',
        max_tokens: 10,
      }),
    };

    const response = await makeRequest(url, options);

    if (response.status === 200) {
      log('✅ Pollinations API key is valid', 'green');
      return true;
    } else if (response.status === 402) {
      log('❌ Pollinations API key has insufficient tier (need SEED tier)', 'red');
      log('   Get a SEED tier token from: https://auth.pollinations.ai/', 'yellow');
      return false;
    } else {
      log(`❌ Pollinations API key failed: ${response.status}`, 'red');
      return false;
    }
  } catch (error) {
    log(`❌ Pollinations API test failed: ${error.message}`, 'red');
    return false;
  }
}

async function testUnstableKey() {
  const key = process.env.INFERENCE_API_KEY;
  const endpoint = process.env.INFERENCE_API_ENDPOINT;

  if (!key) {
    log('❌ INFERENCE_API_KEY not configured', 'red');
    return false;
  }

  try {
    const url = endpoint || 'https://inference.quran.lat/v1/chat/completions';
    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        messages: [{ role: 'user', content: 'Hello' }],
        model: 'gpt-5-chat',
        max_tokens: 10,
      }),
    };

    const response = await makeRequest(url, options);

    if (response.status === 200) {
      log('✅ Unstable API key is valid', 'green');
      return true;
    } else {
      log(`❌ Unstable API key failed: ${response.status}`, 'red');
      return false;
    }
  } catch (error) {
    log(`❌ Unstable API test failed: ${error.message}`, 'red');
    return false;
  }
}

async function main() {
  log('🔑 Testing API Keys for PromptUp Default Models', 'bold');
  log('================================================', 'blue');

  const results = [];

  log('\n📡 Testing optional chat provider keys...', 'blue');
  results.push(await testUnstableKey());
  results.push(await testGeminiKey());
  results.push(await testPollinationsKey());

  const allValid = results.every((r) => r);

  log('\n📊 Summary:', 'blue');
  if (allValid) {
    log('🎉 All optional chat provider keys are working!', 'green');
    log('   Your default models should work properly.', 'green');
  } else {
    log('⚠️  Some API keys need attention.', 'yellow');
    log('   Fix the failed keys to use all default models.', 'yellow');
  }

  log('\n🔗 Get API keys from:', 'blue');
  log('   • Gemini: https://aistudio.google.com/app/apikey', 'yellow');
  log('   • Pollinations: https://auth.pollinations.ai/', 'yellow');
  log('   • Set INFERENCE_API_KEY and INFERENCE_API_ENDPOINT for custom inference.', 'yellow');
}

main().catch(console.error);
