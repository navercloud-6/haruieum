import { traverseContractProcedures } from '@orpc/server';
import { z } from 'zod';
import { appRouter } from '@/lib/adapters/orpc';

export const dynamic = 'force-static';

export function GET() {
  const paths: Record<string, unknown> = {};
  traverseContractProcedures(
    { router: appRouter, path: [] },
    ({ contract, path }) => {
      const { route, inputSchema } = contract['~orpc'];
      const get = route.method === 'GET';
      const input = inputSchema
        ? z.object({ json: inputSchema })
        : z.object({});
      const content = {
        'application/json': { schema: z.toJSONSchema(input, { io: 'input' }) },
      };
      paths[`/api/rpc/${path.join('/')}`] = {
        [get ? 'get' : 'post']: {
          operationId: path.join('.'),
          tags: [path[0]],
          parameters:
            get && inputSchema
              ? [{ name: 'data', in: 'query', required: true, content }]
              : undefined,
          requestBody: get ? undefined : { required: true, content },
          responses: { 200: { description: 'oRPC 응답' } },
        },
      };
    },
  );
  return Response.json({
    openapi: '3.1.0',
    info: { title: '경기 하루이음 API', version: '1.0.0' },
    paths,
  });
}
