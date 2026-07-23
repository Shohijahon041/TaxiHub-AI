import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn', 'log'] });

  app.enableCors();

  const port = Number(process.env.PORT) || 4000;
  try {
    await app.listen(port);
    console.log(`✅ Server port ${port} da ishlayapti`);
  } catch (err: any) {
    if (err.code === 'EADDRINUSE') {
      console.log(`⚠️ Port ${port} band. Port ${port + 1} ishlatilmoqda...`);
      await app.listen(port + 1);
    } else {
      throw err;
    }
  }
}

bootstrap();
