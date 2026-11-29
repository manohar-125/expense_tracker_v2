import { Controller, Get } from '@nestjs/common';
import { Public } from './auth/jwt-auth.guard';

@Public()
@Controller()
export class AppController {
  @Get()
  getRoot() {
    return { status: 'ok', service: 'finledger-api' };
  }

  @Get('health')
  getHealth() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
