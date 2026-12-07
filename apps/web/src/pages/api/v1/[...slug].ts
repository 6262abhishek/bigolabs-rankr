import type { NextApiRequest, NextApiResponse } from 'next';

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
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('@bigolabs/api/dist/src/serverless') as {
    getServerlessApp: () => Promise<ServerlessHandler>;
  };
  cachedHandler = await mod.getServerlessApp();
  return cachedHandler;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const app = await getHandler();
    return app(req, res);
  } catch (err) {
    console.error('Serverless API error:', err);
    return res.status(500).json({
      message: err instanceof Error ? err.message : 'Internal API error',
    });
  }
}
