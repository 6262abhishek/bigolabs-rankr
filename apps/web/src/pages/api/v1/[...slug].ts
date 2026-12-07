import type { NextApiRequest, NextApiResponse } from 'next';
import path from 'path';

export const config = {
  api: {
    bodyParser: false,
    externalResolver: true,
  },
};

type ServerlessHandler = (req: NextApiRequest, res: NextApiResponse) => unknown;
let cachedHandler: ServerlessHandler | null = null;

async function getHandler(): Promise<ServerlessHandler> {
  if (cachedHandler) return cachedHandler;
  const apiEntry = path.resolve(process.cwd(), '../api/dist/src/serverless.js');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require(apiEntry) as { getServerlessApp: () => Promise<ServerlessHandler> };
  cachedHandler = await mod.getServerlessApp();
  return cachedHandler;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const app = await getHandler();
  return app(req, res);
}
