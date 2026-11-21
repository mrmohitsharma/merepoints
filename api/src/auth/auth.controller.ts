import { Body, Controller, Get, Post } from '@nestjs/common';
import { z } from 'zod';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { parse } from '../common/util';
import { AuthService } from './auth.service';
import { E } from '../common/errors';

import { config } from '../config';

/** Verifies Google ID token against Google OAuth2 tokeninfo or development stub. */
export const googleVerifier = async (idToken: string): Promise<{ sub: string; email?: string; name?: string }> => {
  if (config.otpDevEcho && idToken.startsWith('test_')) {
    const parts = idToken.split('_');
    return {
      sub: parts[1] || 'test_google_sub_123',
      email: parts[2] ? `${parts[2]}@gmail.com` : 'testuser@gmail.com',
      name: 'Test Google User',
    };
  }

  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!res.ok) {
    throw E.unauth('Invalid Google ID token');
  }
  const data: any = await res.json().catch(() => ({}));
  if (!data.sub) {
    throw E.unauth('Google user ID (sub) not found in token');
  }

  if (config.googleClientId) {
    const allowed = config.googleClientId.split(',').map((s) => s.trim()).filter(Boolean);
    const matchesAud = allowed.includes(data.aud);
    const matchesAzp = data.azp ? allowed.includes(data.azp) : false;
    if (allowed.length && !matchesAud && !matchesAzp) {
      throw E.unauth('Google ID token audience mismatch');
    }
  }

  return {
    sub: data.sub,
    email: data.email,
    name: data.name,
  };
};

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public() @Post('otp')
  requestOtp(@Body() body: unknown) {
    const { mobile } = parse(z.object({ mobile: z.string() }), body);
    return this.auth.requestOtp(mobile);
  }

  @Public() @Post('verify')
  verify(@Body() body: unknown) {
    const b = parse(z.object({ mobile: z.string(), code: z.string().regex(/^\d{6}$/), linkToken: z.string().optional() }), body);
    return this.auth.verifyOtp(b.mobile, b.code, b.linkToken);
  }

  @Public() @Post('google')
  google(@Body() body: unknown) {
    const { idToken } = parse(z.object({ idToken: z.string().min(10) }), body);
    return this.auth.google(idToken, googleVerifier);
  }

  @Get('me')
  me(@CurrentUser() u: AuthUser) {
    return this.auth.me(u.id);
  }
}
