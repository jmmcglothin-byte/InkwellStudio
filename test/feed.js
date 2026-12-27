// Serves a folder of finished installers on this computer, so an update can be tested before it is published.
const http = require('http'), fs = require('fs'), path = require('path'), dir = path.resolve(process.argv[2]);
http.createServer((q, r) => { const f = path.join(dir, path.basename(decodeURIComponent(q.url.split('?')[0]))); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(r); }).listen(5080, '127.0.0.1');
