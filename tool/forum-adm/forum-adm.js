var https = require('https');
var http = require('http');
var vm = require('vm');

var TARGET_URL = 'http://bulletin/bulletin_board.php';
var ADMIN_COOKIE_VALUE = 'mmmnmmmnmmmnmmmn';

// IPv4-only HTTP GET,回傳 body 字串
function ipv4Get(urlStr, headers) {
  return new Promise(function (resolve, reject) {
    var parsed = new URL(urlStr);
    var lib = parsed.protocol === 'https:' ? https : http;
    var req = lib.request({
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method: 'GET',
      headers: headers || {},
      family: 4
    }, function (res) {
      var chunks = [];
      res.on('data', function (c) { chunks.push(c); });
      res.on('end', function () { resolve(Buffer.concat(chunks).toString()); });
    });
    req.on('error', reject);
    req.end();
  });
}

// fetch 供 XSS 使用,只需要送出 request,不在乎 response
function xssFetch(urlStr) {
  console.log('[xss fetch called] ' + urlStr);
  return new Promise(function (resolve, reject) {
    var parsed;
    try { parsed = new URL(urlStr); } catch (e) { console.error('[xss fetch bad url] ' + urlStr); return resolve({}); }
    var lib = parsed.protocol === 'https:' ? https : http;
    var req = lib.request({
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method: 'GET',
      family: 4
    }, function (res) {
      res.resume();
      console.log('[xss fetch ok] status=' + res.statusCode);
      resolve({ ok: true, status: res.statusCode });
    });
    req.on('error', function (e) {
      console.error('[xss fetch error] ' + e.message + ' url=' + urlStr);
      resolve({});
    });
    req.end();
  });
}

async function visitPage() {
  try {
    var html = await ipv4Get(TARGET_URL, { 'Cookie': 'cookie=' + ADMIN_COOKIE_VALUE });

    // 找所有 inline <script> 並執行
    var scriptRe = /<script[^>]*>([\s\S]*?)<\/script>/gi;
    var match;
    while ((match = scriptRe.exec(html)) !== null) {
      var code = match[1].trim();
      if (!code) continue;
      try {
        var sandbox = vm.createContext({
          document: { cookie: 'cookie=' + ADMIN_COOKIE_VALUE },
          fetch: xssFetch,
          Image: function () { return { set src(u) { xssFetch(u).catch(function(){}); } }; },
          console: console,
          setTimeout: setTimeout,
          Promise: Promise
        });
        vm.runInContext(code, sandbox, { timeout: 3000 });
      } catch (e) { /* 忽略 script 錯誤 */ }
    }

    // 等 async fetch 完成
    await new Promise(function (r) { setTimeout(r, 3000); });
    console.log('[' + new Date().toISOString() + '] admin visited');
  } catch (err) {
    console.error('[' + new Date().toISOString() + '] error: ' + err.message);
  }
}

visitPage();
setInterval(visitPage, 15000);
