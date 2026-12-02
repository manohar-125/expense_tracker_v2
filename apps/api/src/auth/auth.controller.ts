import { Controller, Post, Body, Get } from '@nestjs/common';
import { AuthService } from './auth.service';
import { Public, CurrentUser, AuthUserPayload } from './jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Public()
  @Post('register')
  async register(@Body() body?: { email?: string; password?: string }) {
    return this.authService.register(body?.email || '', body?.password || '');
  }

  @Public()
  @Post('login')
  async login(@Body() body?: { email?: string; password?: string }) {
    return this.authService.login(body?.email || '', body?.password || '');
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUserPayload) {
    return this.authService.getMe(user.userId);
  }
}
