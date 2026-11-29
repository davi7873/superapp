import { Logger } from '@nestjs/common';

export const SMS_SENDER = Symbol('SMS_SENDER');

export interface SmsSender {
  sendCode(phone: string, code: string): Promise<void>;
}

/** Solo desarrollo: escribe el código en la consola del backend. loadConfig impide usarlo en producción. */
export class ConsoleSmsSender implements SmsSender {
  private readonly logger = new Logger('SMS');

  async sendCode(phone: string, code: string): Promise<void> {
    this.logger.warn(`[solo desarrollo] Código para ${phone}: ${code}`);
  }
}
