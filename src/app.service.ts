import { Injectable } from '@nestjs/common';
@Injectable()
export class AppService {
  getHealthCheck(): object {
    return {
      status: 'ok',
      message: 'Bandhan Api Is Running',
      timestamp: new Date().toISOString(),
    };
  }
}
