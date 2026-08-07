const express = require('express');

const app = express();
app.use(express.json());

const port = process.env.PORT || 3000;
const targetUrl = process.env.TARGET_URL;
const basicLogin = process.env.BASIC_AUTH_LOGIN;
const basicPassword = process.env.BASIC_AUTH_PASSWORD;
const whatsappGetUrl = process.env.WHATSAPP_GET_URL;
const whatsappPostUrl = process.env.WHATSAPP_POST_URL;

const missing = [];
if (!targetUrl) missing.push('TARGET_URL');
if (!basicLogin) missing.push('BASIC_AUTH_LOGIN');
if (!basicPassword) missing.push('BASIC_AUTH_PASSWORD');
if (!whatsappGetUrl) missing.push('WHATSAPP_GET_URL');
if (!whatsappPostUrl) missing.push('WHATSAPP_POST_URL');

if (missing.length) {
  console.error(`Missing required env variables: ${missing.join(', ')}`);
  process.exit(1);
}

const authHeader = 'Basic ' + Buffer.from(`${basicLogin}:${basicPassword}`).toString('base64');

async function proxyRequest(method, body, query) {
  let url = targetUrl;
  if (query && Object.keys(query).length) {
    const params = new URLSearchParams(query).toString();
    url += (url.includes('?') ? '&' : '?') + params;
  }

  const options = {
    method,
    headers: {
      'Authorization': authHeader,
      'Content-Type': 'application/json',
    },
  };
  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}

  return { status: response.status, body: json || text };
}

app.get('/', async (req, res) => {
  res.status(200).end();
});

app.post('/', async (req, res) => {
  res.status(200).end();
});

app.get('/api', async (req, res) => {
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);

  console.log(`\n${timestamp} GET /`);
  console.log(`Query: ${JSON.stringify(req.query)}`);

  try {
    const result = await proxyRequest('GET', null, req.query);
    console.log(`Target response: ${result.status}`);
    console.log(JSON.stringify(result.body, null, 2));

    res.status(result.status).send(typeof result.body === 'string' ? result.body : JSON.stringify(result.body));
  } catch (err) {
    console.error('Proxy error:', err.message);
    res.status(502).end();
  }
});

app.post('/api', async (req, res) => {
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);

  console.log(`\n${timestamp} POST /`);
  console.log('Request body:');
  console.log(JSON.stringify(req.body, null, 2));

  try {
    const result = await proxyRequest('POST', req.body);
    console.log(`Target response: ${result.status}`);
    console.log(JSON.stringify(result.body, null, 2));

    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Proxy error:', err.message);
    res.status(502).end();
  }
});

app.get(/^\/whatsapp(\/.*)?$/, async (req, res) => {
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const suffix = req.originalUrl.replace(/^\/whatsapp/, '');
  const url = whatsappGetUrl.replace(/\/+$/, '') + suffix;

  console.log(`\n${timestamp} GET /whatsapp${suffix}`);
  console.log('Headers:', JSON.stringify(req.headers, null, 2));
  console.log(`Forwarding to: ${url}`);

  try {
    const forwardHeaders = {};
    if (req.headers.authorization) forwardHeaders.authorization = req.headers.authorization;
    if (req.headers['content-type']) forwardHeaders['content-type'] = req.headers['content-type'];
    console.log('Forward headers:', JSON.stringify(forwardHeaders, null, 2));

    const response = await fetch(url, {
      method: 'GET',
      headers: forwardHeaders,
    });

    const text = await response.text();

    console.log(`WhatsApp response: ${response.status}`);
    console.log(text.slice(0, 500));

    res.status(response.status)
       .set('content-type', response.headers.get('content-type') || 'text/plain')
       .send(text);
  } catch (err) {
    console.error('Proxy error:', err.message);
    res.status(502).end();
  }
});

app.post(/^\/whatsapp(\/.*)?$/, async (req, res) => {
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const suffix = req.originalUrl.replace(/^\/whatsapp/, '');
  const url = whatsappPostUrl.replace(/\/+$/, '') + suffix;

  console.log(`\n${timestamp} POST /whatsapp${suffix}`);
  console.log('Request body:');
  console.log(JSON.stringify(req.body, null, 2));
  console.log('Headers:', JSON.stringify(req.headers, null, 2));
  console.log(`Forwarding to: ${url}`);

  try {
    const forwardHeaders = {};
    if (req.headers.authorization) forwardHeaders.authorization = req.headers.authorization;
    if (req.headers['content-type']) forwardHeaders['content-type'] = req.headers['content-type'];
    console.log('Forward headers:', JSON.stringify(forwardHeaders, null, 2));
    console.log('Forward body:', JSON.stringify(req.body));

    const response = await fetch(url, {
      method: 'POST',
      headers: forwardHeaders,
      body: JSON.stringify(req.body),
    });

    const text = await response.text();

    console.log(`WhatsApp response: ${response.status}`);
    console.log(text.slice(0, 500));

    res.status(response.status)
       .set('content-type', response.headers.get('content-type') || 'text/plain')
       .send(text);
  } catch (err) {
    console.error('Proxy error:', err.message);
    res.status(502).end();
  }
});

app.listen(port, () => {
  console.log(`\nListening on port ${port}`);
  console.log(`Proxying to: ${targetUrl}\n`);
});
