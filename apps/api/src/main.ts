import './load-env.js';
import 'reflect-metadata';
import {Logger} from '@nestjs/common';
import {NestFactory} from '@nestjs/core';
import {FastifyAdapter, NestFastifyApplication} from '@nestjs/platform-fastify';
import {DocumentBuilder, SwaggerModule} from '@nestjs/swagger';
import multipart from '@fastify/multipart';
import compress from '@fastify/compress';
import {constants as zlib} from 'node:zlib';
import {AppModule} from './module.js';
import {startOutboundWorker} from './whatsapp-outbound.js';
import {startResponder} from './whatsapp-responder.js';
import {startTaskReminders} from './crm-pipeline.js';
import {startFollowups} from './crm-followups.js';
import {startQuoteDelivery} from './crm-requests.js';
import {startWebQuoteWatcher} from './web-quote-check.js';

async function bootstrap() {
  const adapter = new FastifyAdapter({logger: true});
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
    bufferLogs: true,
    rawBody: true,
  });
  // Comprime las respuestas JSON (listas de productos, clientes, presupuestos): bajan ~10 veces de tamaño.
  // Brotli en calidad 4: casi igual de chico que el máximo y mucho más rápido de calcular.
  // El canal en vivo del CRM escribe directo al socket (reply.raw), así que no pasa por acá.
  await app.register(compress, {
    threshold: 1024,
    encodings: ['br', 'gzip'],
    brotliOptions: {params: {[zlib.BROTLI_PARAM_QUALITY]: 4}},
    zlibOptions: {level: 6},
  });
  await app.register(multipart, {
    limits: {fileSize: 2 * 1024 * 1024, files: 1},
  });
  const defaultOrigins = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ];
  const configured = (process.env.APP_ORIGIN ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowed = new Set([...defaultOrigins, ...configured]);
  app.enableCors({
    origin: (origin, cb) => {
      if (!origin || allowed.has(origin)) {
        cb(null, true);
        return;
      }
      // En desarrollo, permitir LAN local (ej. http://192.168.x.x:3000).
      if (
        process.env.NODE_ENV !== 'production' &&
        /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/i.test(
          origin,
        )
      ) {
        cb(null, true);
        return;
      }
      cb(null, false);
    },
    credentials: true,
  });
  app.setGlobalPrefix('api');
  const cfg = new DocumentBuilder()
    .setTitle('The Gamer Shop API')
    .setVersion('1.0')
    .addCookieAuth('tgs_session')
    .build();
  SwaggerModule.setup('openapi', app, SwaggerModule.createDocument(app, cfg));
  // Registrar / y /health DESPUÉS de init: si se hace antes, Nest puede taparlas
  // con el 404 y Railway sigue viendo NO_ENCONTRADO.
  await app.init();
  const fastify = app.getHttpAdapter().getInstance();
  const edgeHealth = () => ({status: 'ok', time: new Date().toISOString()});
  for (const path of ['/', '/health'] as const) {
    try {
      fastify.get(path, async () => edgeHealth());
    } catch {
      // Ya existía la ruta (reintento de registro).
    }
  }
  await app.listen(Number(process.env.PORT ?? 3001), '::');
  // El drenador de la cola de WhatsApp vive en este proceso a propósito: la API es
  // la que con seguridad está desplegada (sirve el webhook), y una cola que no drena
  // sería un fallo silencioso. La toma de trabajo es segura con varias instancias.
  startOutboundWorker();
  // Responde los chats cuya espera venció (el cliente terminó de escribir).
  startResponder();
  // Avisa en la campana las tareas del CRM que vencen.
  startTaskReminders();
  // Seguimiento automático de presupuestos sin respuesta (si está activado).
  startFollowups();
  startQuoteDelivery();
  // Presupuestos web vencidos (2 días): revisa precios y stock contra la tienda.
  startWebQuoteWatcher();
  Logger.log(
    JSON.stringify({event: 'api_started', port: Number(process.env.PORT ?? 3001)}),
    'Bootstrap',
  );
}

// Nunca silenciar un fallo de arranque: sin este log el proceso moría sin explicación.
bootstrap().catch((error: unknown) => {
  console.error(
    JSON.stringify({
      event: 'api_bootstrap_failed',
      error: error instanceof Error ? error.message : String(error),
    }),
  );
  if (error instanceof Error && error.stack) console.error(error.stack);
  process.exitCode = 1;
});
