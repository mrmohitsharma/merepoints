import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminCtx, AdminOnly, AuthUser, CurrentAdmin, CurrentShop, CurrentUser, Public, ShopCtx, ShopRoute } from '../common/auth';
import { parse } from '../common/util';
import { AdminProInput, CityApproval, LeadInput, ProFields, ProsService, QuickInput } from './pros.service';

/** Our own proxy appends the caller's address last; anything before it can be faked. */
const callerIp = (req: Request) => String(req.headers['x-forwarded-for'] ?? '').split(',').pop()?.trim() || req.ip || 'unknown';

@Controller('public')
export class ProPublicController {
  constructor(private pros: ProsService) {}
  @Public() @Get('contractor-signup') signupOptions() { return this.pros.quickOptions(); }
  /** "List yourself": name, number, city and work. */
  @Public() @Post('contractor-signup')
  signup(@Req() req: Request, @Body() body: unknown) { return this.pros.quickSignup(callerIp(req), parse(QuickInput, body)); }

  /** The website's forms: reach a person, contact Mere Points, ask to remove a profile. */
  @Public() @Post('leads')
  lead(@Req() req: Request, @Body() body: unknown) {
    return this.pros.createLead(callerIp(req), parse(LeadInput, body));
  }
}

/** A person managing their own profile. */
@Controller('me/pro')
export class ProMeController {
  constructor(private pros: ProsService) {}
  @Get('options') options() { return this.pros.options(); }
  @Get() mine(@CurrentUser() u: AuthUser) { return this.pros.mine(u.id); }
  @Put() save(@CurrentUser() u: AuthUser, @Body() body: unknown) { return this.pros.saveMine(u.id, parse(ProFields, body)); }
  @Delete() remove(@CurrentUser() u: AuthUser) { return this.pros.removeMine(u.id); }
}

/** A shop recommending its own customers. */
@Controller('shop/pros')
export class ProShopController {
  constructor(private pros: ProsService) {}
  @ShopRoute({ owner: true }) @Get() list(@CurrentShop() s: ShopCtx) { return this.pros.shopPros(s.id); }
  @ShopRoute({ owner: true, writes: true }) @Put(':proId')
  set(@CurrentShop() s: ShopCtx, @Param('proId') i: string, @Body() body: unknown) {
    return this.pros.recommend(s.id, Number(i), parse(z.object({ recommended: z.boolean() }), body).recommended);
  }
}

const ops = ['owner', 'ops'] as const;
const team = ['owner', 'ops', 'support'] as const;

@Controller('admin/pros')
export class ProAdminController {
  constructor(private pros: ProsService) {}

  @AdminOnly(...team) @Get('options') options() { return this.pros.options(); }
  @AdminOnly(...team) @Get('leads') leads(@Query('kind') kind?: string, @Query('status') status?: string) { return this.pros.leads({ kind, status }); }
  @AdminOnly(...team) @Post('leads/:id/status')
  leadStatus(@CurrentAdmin() a: AdminCtx, @Param('id') i: string, @Body() body: unknown) {
    return this.pros.setLeadStatus(a.id, Number(i), parse(z.object({ status: z.enum(['new', 'contacted', 'closed']) }), body).status);
  }

  @AdminOnly(...ops) @Post('import')
  import(@CurrentAdmin() a: AdminCtx, @Body() body: unknown) {
    const b = parse(z.object({ csv: z.string().min(10).max(2_000_000), dryRun: z.boolean().default(true) }), body);
    return this.pros.importCsv(a.id, b.csv, b.dryRun);
  }

  @AdminOnly(...team) @Get('city-requests') cityRequests() { return this.pros.cityRequests(); }
  @AdminOnly(...ops) @Post('city-requests/approve')
  approveCity(@CurrentAdmin() a: AdminCtx, @Body() body: unknown) { return this.pros.approveCity(a.id, parse(CityApproval, body)); }
  @AdminOnly(...ops) @Post('city-requests/dismiss')
  dismissCity(@CurrentAdmin() a: AdminCtx, @Body() body: unknown) { return this.pros.dismissCity(a.id, parse(z.object({ typed: z.string().min(2).max(60) }), body).typed); }

  @AdminOnly(...team) @Get() list(@Query('status') status?: string, @Query('city') city?: string, @Query('q') q?: string) { return this.pros.list({ status, city, q }); }
  @AdminOnly(...team) @Get(':id') get(@Param('id') i: string) { return this.pros.get(Number(i)); }
  @AdminOnly(...ops) @Post() create(@CurrentAdmin() a: AdminCtx, @Body() body: unknown) { return this.pros.create(a.id, parse(AdminProInput, body)); }
  @AdminOnly(...ops) @Put(':id') update(@CurrentAdmin() a: AdminCtx, @Param('id') i: string, @Body() body: unknown) { return this.pros.update(a.id, Number(i), parse(AdminProInput, body)); }

  @AdminOnly(...ops) @Post(':id/status')
  status(@CurrentAdmin() a: AdminCtx, @Param('id') i: string, @Body() body: unknown) {
    const b = parse(z.object({ action: z.enum(['approve', 'reject', 'remove', 'approve_edit', 'reject_edit']), reason: z.string().max(200).optional() }), body);
    return this.pros.setStatus(a.id, Number(i), b.action, b.reason);
  }

  @AdminOnly(...ops) @Post(':id/link')
  link(@CurrentAdmin() a: AdminCtx, @Param('id') i: string, @Body() body: unknown) { return this.pros.link(a.id, Number(i), parse(z.object({ mobile: z.string().min(10).max(15) }), body).mobile); }

  @AdminOnly(...ops) @Post(':id/recommendations')
  recommend(@CurrentAdmin() a: AdminCtx, @Param('id') i: string, @Body() body: unknown) {
    const b = parse(z.object({ listingId: z.number().int().positive(), recommended: z.boolean() }), body);
    return this.pros.adminRecommend(a.id, Number(i), b.listingId, b.recommended);
  }
}
