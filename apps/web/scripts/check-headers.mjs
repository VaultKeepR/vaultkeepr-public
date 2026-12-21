import http from 'https';

const options = {
  hostname: 'vaultkeepr.xyz',
  path: '/sitemap.xml',
  headers: {
    'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
  }
};

http.get(options, (res) => {
  console.log('STATUS:', res.statusCode);
  console.log('HEADERS:', JSON.stringify(res.headers, null, 2));
  let body = '';
  res.on('data', (chunk) => body += chunk);
  res.on('end', () => {
    console.log('BODY LENGTH:', body.length);
    console.log('BODY PREFIX:', body.slice(0, 100));
  });
}).on('error', (err) => {
  console.error('Error fetching sitemap:', err);
});