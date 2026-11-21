import { Body, Controller, Get, Post } from '@nestjs/common';
import { z } from 'zod';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { parse } from '../common/util';
import { AuthService } from './auth.service';
import { E } from '../common/errors';
import { OAuth2Client } from 'google-auth-library';
import { config } from '../config';

let googleClient: OAuth2Client | null = null;
/** Checks the Google ID token's signature and audience (GOOGLE_CLIENT_IDS) with Google's public keys. */
export const googleVerifier = async (idToken: string): Promise<{ sub: string; email?: string; name?: string }> => {
  if (config.otpDevEcho && idToken.startsWith('test_')) {
    const parts = idToken.split('_');
    return {
      sub: parts[1] || 'test_google_sub_123',
      email: parts[2] ? `${parts[2]}@gmail.com` : 'testuser@gmail.com',
      name: 'Test Google User',
    };
  }

  const clientIds = config.googleClientIds.length
    ? config.googleClientIds
    : (config.googleClientId ? config.googleClientId.split(',').map((s) => s.trim()).filter(Boolean) : []);

  if (!clientIds.length) {
    throw E.bad('GOOGLE_NOT_CONFIGURED', 'Google sign-in is not switched on yet. Use mobile OTP or email.');
  }

  googleClient ??= new OAuth2Client();
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: clientIds });
    const p = ticket.getPayload();
    if (!p?.sub || p.email_verified === false) {
      throw E.bad('GOOGLE_FAILED', 'Google account email is not verified');
    }
    return { sub: p.sub, email: p.email, name: p.name };
  } catch (err: any) {
    if (err?.code === 'GOOGLE_FAILED' || err?.code === 'GOOGLE_NOT_CONFIGURED') throw err;
    throw E.unauth(err?.message || 'Invalid Google ID token');
  }
};

const email = z.string().trim().toLowerCase().email('Enter a valid email').max(120);
export const Password = z.string()
  .min(8, 'Password must be at least 8 characters').max(72, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password needs at least one letter').regex(/\d/, 'Password needs at least one number');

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

  @Public() @Post('google/link')
  linkGoogle(@Body() body: unknown) {
    const b = parse(z.object({ mobile: z.string(), linkToken: z.string().min(10) }), body);
    return this.auth.linkGoogle(b.mobile, b.linkToken);
  }

  @Public() @Post('email/signup')
  emailSignup(@Body() body: unknown) {
    return this.auth.emailSignup(parse(z.object({ email, password: Password, mobile: z.string(), code: z.string().regex(/^\d{6}$/), name: z.string().trim().min(2).max(80).optional() }), body));
  }

  @Public() @Post('email/login')
  emailLogin(@Body() body: unknown) {
    return this.auth.emailLogin(parse(z.object({ email, password: z.string().min(1).max(72) }), body));
  }

  @Public() @Post('password/forgot')
  forgot(@Body() body: unknown) {
    return this.auth.forgotPassword(parse(z.object({ email }), body).email);
  }

  @Public() @Post('password/reset')
  reset(@Body() body: unknown) {
    return this.auth.resetPassword(parse(z.object({ email, code: z.string().regex(/^\d{6}$/), password: Password }), body));
  }

  @Get('me')
  me(@CurrentUser() u: AuthUser) {
    return this.auth.me(u.id);
  }
}
