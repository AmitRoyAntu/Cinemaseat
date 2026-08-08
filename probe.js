// Quick health probe against the local backend.
const endpoints = [
  ['GET', '/api/health'],
  ['GET', '/api/movies'],
  ['GET', '/api/movies/1/showtimes'],
  ['GET', '/api/showtimes/1/seats'],
];

(async () => {
  for (const [method, path] of endpoints) {
    try {
      const res = await fetch(`http://127.0.0.1:5001${path}`, { method });
      const body = await res.text();
      console.log(`${method} ${path} -> ${res.status}`);
      console.log(`  body: ${body.slice(0, 200)}${body.length > 200 ? '...' : ''}`);
      console.log('');
    } catch (e) {
      console.log(`${method} ${path} -> ERROR: ${e.message}`);
      console.log('');
    }
  }
})();
