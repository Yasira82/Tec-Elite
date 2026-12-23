import { ownDataRoutes } from './helpers/own-data';

ownDataRoutes([
  { name: 'GET elite/recognition', load: async () => (await import('@/app/api/bff/elite/recognition/route')).GET, publicHalf: true },
], () => ({ data: { recognitions: [] } }));
