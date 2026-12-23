const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomInt, randomUUID } = require('node:crypto');
const { gzipSync } = require('node:zlib');

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };

// Deliver the startup scripts in document order with the page so a failed
// individual script request cannot leave the menu partially initialized.
function buildGamePage() {
    const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    const bundled = html.replace(/<script src="(js\/[^"?]+\.js)(?:\?[^"]*)?"><\/script>/g, (_, file) => {
        const source = fs.readFileSync(path.join(__dirname, file), 'utf8');
        return '<script>\n' + source.replace(/<\/script/gi, '<\\/script') + '\n</script>';
    }).replace(/<link rel="stylesheet" href="(style\.css)(?:\?[^"]*)?">/, (_, file) => {
        const css = fs.readFileSync(path.join(__dirname, file), 'utf8');
        return '<style>\n' + css + '\n</style>';
    });
    const content = Buffer.from(bundled);
    return { content, compressed: gzipSync(content) };
}

function createServer() {
    const gamePage = buildGamePage();
    const rooms = new Map();
    const ttl = 90000;
    function json(response, status, body) {
        response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
    }
    function prune() {
        const now = Date.now();
        for (const [code, room] of rooms) {
            if (now - room.host.seen > ttl || (room.guest && now - room.guest.seen > ttl)) rooms.delete(code);
        }
    }
    async function body(request) {
        let data = '';
        for await (const chunk of request) {
            data += chunk;
            if (data.length > 100000) throw new Error('Request too large.');
        }
        return JSON.parse(data || '{}');
    }
    function player() { return { token: randomUUID(), seen: Date.now() }; }
    async function api(request, response, url) {
        prune();
        const parts = url.pathname.split('/').slice(3);
        const [code, action] = parts;
        if (!code && request.method === 'POST') {
            if (rooms.size >= 1000) return json(response, 503, { error: 'Too many rooms. Try again shortly.' });
            let key;
            do { key = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(''); } while (rooms.has(key));
            const host = player();
            rooms.set(key, { host, guest: null, offer: null, answer: null });
            return json(response, 201, { code: key, token: host.token });
        }
        const room = rooms.get(code);
        if (!room) return !action && request.method === 'GET'
            ? json(response, 200, { closed: true })
            : json(response, 404, { error: 'Room not found or expired.' });
        if (action === 'join' && request.method === 'POST') {
            if (room.guest) return json(response, 409, { error: 'This room is full.' });
            room.guest = player();
            return json(response, 200, { code, token: room.guest.token });
        }
        const token = request.headers.authorization;
        const role = token === 'Bearer ' + room.host.token ? 'host' :
            room.guest && token === 'Bearer ' + room.guest.token ? 'guest' : null;
        if (!role) return json(response, 403, { error: 'Room access expired.' });
        room[role].seen = Date.now();
        if (!action && request.method === 'GET') {
            return json(response, 200, { joined: !!room.guest, offer: role === 'guest' ? room.offer : null, answer: role === 'host' ? room.answer : null });
        }
        if (action === 'leave' && request.method === 'POST') {
            rooms.delete(code);
            return json(response, 200, {});
        }
        if (request.method === 'POST' && action === (role === 'host' ? 'offer' : 'answer')) {
            const description = await body(request);
            if (description?.type !== action || typeof description.sdp !== 'string' || description.sdp.length > 90000) {
                return json(response, 400, { error: 'Invalid connection details.' });
            }
            room[action] = description;
            return json(response, 200, {});
        }
        return json(response, 404, { error: 'Unknown room action.' });
    }
    return http.createServer(async (request, response) => {
        try {
            const url = new URL(request.url, 'http://localhost');
            if (url.pathname === '/api/rooms' || url.pathname.startsWith('/api/rooms/')) {
                return await api(request, response, url);
            }
            if (['/', '/index.html'].includes(url.pathname) && ['GET', 'HEAD'].includes(request.method)) {
                const gzip = (request.headers['accept-encoding'] || '').split(',').some(encoding => {
                    const [name, quality = 'q=1'] = encoding.trim().toLowerCase().split(';');
                    return name.trim() === 'gzip' && Number(quality.trim().slice(2)) > 0;
                });
                const content = gzip ? gamePage.compressed : gamePage.content;
                const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Vary': 'Accept-Encoding', 'Content-Length': content.length };
                if (gzip) headers['Content-Encoding'] = 'gzip';
                return response.writeHead(200, headers).end(request.method === 'HEAD' ? undefined : content);
            }
            const name = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
            const file = path.resolve(__dirname, '.' + name);
            const relative = path.relative(__dirname, file).split(path.sep).join('/');
            if (!['index.html', 'style.css'].includes(relative) && !/^(js|imges)\/[\w./ -]+$/.test(relative)) {
                return response.writeHead(404).end();
            }
            const type = mime[path.extname(file).toLowerCase()];
            if (!type || !['GET', 'HEAD'].includes(request.method)) return response.writeHead(404).end();
            const content = await fs.promises.readFile(file);
            response.writeHead(200, {
                'Content-Type': type,
                'Cache-Control': relative.startsWith('imges/') ? 'public, max-age=3600' : 'no-cache'
            }).end(request.method === 'HEAD' ? undefined : content);
        } catch (error) {
            if (!response.headersSent) json(response, error.code === 'ENOENT' ? 404 : 400, { error: 'Request could not be completed.' });
            else response.end();
        }
    });
}

if (require.main === module) {
    const port = Number(process.env.PORT) || 10000;
    createServer().listen(port, '0.0.0.0', () => console.log('Mana Brawl listening on port ' + port));
}
module.exports = { createServer };
