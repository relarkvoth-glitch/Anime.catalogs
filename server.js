import http from 'node:http';
import { handle } from './src/app.js';

const port = Number(process.env.PORT) || 7000;
http.createServer(handle).listen(port, () => {
  console.log(`Anime Catalogs running: http://127.0.0.1:${port}/configure`);
});
