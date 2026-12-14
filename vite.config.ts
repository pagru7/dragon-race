import { defineConfig, type Plugin } from 'vite';

function leaderboardApiPlugin(): Plugin {
  return {
    name: 'dragon-race-leaderboard-api',
    async configureServer(server) {
      const { handleApiRequest } = await import('./server/api.mjs');
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/')) {
          next();
          return;
        }
        handleApiRequest(req, res).catch(next);
      });
    }
  };
}

export default defineConfig({
  plugins: [leaderboardApiPlugin()],
  server: {
    port: 5173,
    open: false
  }
});
