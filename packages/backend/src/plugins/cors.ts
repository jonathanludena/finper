import cors from '@fastify/cors';
import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';

async function corsPlugin(fastify: FastifyInstance): Promise<void> {
  await fastify.register(cors, {
    origin: ['http://localhost:4321'],
    methods: ['GET', 'PUT', 'POST', 'DELETE', 'OPTIONS'],
  });
}

export default fp(corsPlugin);
