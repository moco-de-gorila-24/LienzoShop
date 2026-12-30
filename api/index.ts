// Vercel sends every /api request here (see vercel.json).
import { app } from "../server/index.js";

const handler = (request: Request) => app.fetch(request);

export const GET = handler;
export const POST = handler;
export const PATCH = handler;
export const DELETE = handler;
