import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { AdminCtx, AdminOnly, AuthUser, CurrentAdmin, CurrentUser, Public } from '../common/auth';
import { parse } from '../common/util';
import { ListingInput, SeoService } from './seo.service';
import { ProsService } from '../pros/pros.service';

/** Data for the static website build (published shop pages only). */
@Controller('public/seo')
export class SeoPublicController {
  constructor(private seo: SeoService, private pros: ProsService) {}
  @Public() @Get('export')
  async export() { return { ...(await this.seo.exportForSite()), ...(await this.pros.exportForSite()) }; }
}

/** Reviews by customers who bought at the shop. */
@Controller('me/shops')
export class SeoReviewController {
  constructor(private seo: SeoService) {}

  @Get(':shopId/review')
  mine(@CurrentUser() u: AuthUser, @Param('shopId') shopId: string) { return this.seo.myReview(u.id, Number(shopId)); }

  @Put(':shopId/review')
  save(@CurrentUser() u: AuthUser, @Param('shopId') shopId: string, @Body() body: unknown) {
    return this.seo.saveReview(u.id, Number(shopId), parse(z.object({ rating: z.number().int().min(1).max(5), body: z.string().max(600).nullable().optional() }), body));
  }
}

const id = (s: string) => Number(s);
const ops = ['owner', 'ops'] as const;

@Controller('admin/seo')
export class SeoAdminController {
  constructor(private seo: SeoService) {}

  @AdminOnly() @Get('meta') meta() { return this.seo.meta(); }

  @AdminOnly(...ops) @Post('cities')
  createCity(@CurrentAdmin() a: AdminCtx, @Body() body: unknown) {
    const b = parse(CityInput.extend({ slug: z.string().min(2).max(40) }), body);
    return this.seo.saveCity(a.id, b.slug, b, true);
  }

  @AdminOnly(...ops) @Put('cities/:slug')
  updateCity(@CurrentAdmin() a: AdminCtx, @Param('slug') slug: string, @Body() body: unknown) { return this.seo.saveCity(a.id, slug, parse(CityInput, body), false); }

  @AdminOnly(...ops) @Post('areas')
  createArea(@CurrentAdmin() a: AdminCtx, @Body() body: unknown) { return this.seo.saveArea(a.id, null, parse(AreaInput, body)); }

  @AdminOnly(...ops) @Put('areas/:id')
  updateArea(@CurrentAdmin() a: AdminCtx, @Param('id') i: string, @Body() body: unknown) { return this.seo.saveArea(a.id, id(i), parse(AreaInput, body)); }

  @AdminOnly(...ops) @Post('brands')
  createBrand(@CurrentAdmin() a: AdminCtx, @Body() body: unknown) { return this.seo.saveBrand(a.id, null, parse(BrandInput, body)); }

  @AdminOnly(...ops) @Put('brands/:id')
  updateBrand(@CurrentAdmin() a: AdminCtx, @Param('id') i: string, @Body() body: unknown) { return this.seo.saveBrand(a.id, id(i), parse(BrandInput, body)); }

  @AdminOnly(...ops) @Put('categories/:code')
  category(@CurrentAdmin() a: AdminCtx, @Param('code') code: string, @Body() body: unknown) {
    return this.seo.saveCategorySeo(a.id, code, parse(z.object({
      seoSlug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/), nameHi: z.string().min(1).max(80), shopsLabel: z.string().min(2).max(80), shopsLabelHi: z.string().min(2).max(80),
    }), body));
  }

  @AdminOnly() @Get('page-texts')
  pageText(@Query('key') key: string) { return this.seo.pageText(key); }

  @AdminOnly(...ops) @Put('page-texts')
  savePageText(@CurrentAdmin() a: AdminCtx, @Body() body: unknown) {
    const b = parse(z.object({
      key: z.string().min(2).max(200), intro: z.string().max(20000).nullable().optional(), introHi: z.string().max(20000).nullable().optional(),
      faq: z.array(z.object({ q: z.string().min(3).max(200), a: z.string().min(3).max(1000), qHi: z.string().max(200).optional(), aHi: z.string().max(1000).optional() })).max(12).optional(),
    }), body);
    return this.seo.savePageText(a.id, b.key, b);
  }

  @AdminOnly() @Get('listings')
  listings(@Query('city') city?: string, @Query('status') status?: string, @Query('q') q?: string, @Query('member') member?: string) {
    return this.seo.listListings({ city, status, q, member });
  }

  @AdminOnly() @Get('listings/:id') listing(@Param('id') i: string) { return this.seo.getListing(id(i)); }

  @AdminOnly(...ops) @Post('listings')
  create(@CurrentAdmin() a: AdminCtx, @Body() body: unknown) { return this.seo.createListing(a.id, parse(ListingInput, body)); }

  @AdminOnly(...ops) @Put('listings/:id')
  update(@CurrentAdmin() a: AdminCtx, @Param('id') i: string, @Body() body: unknown) { return this.seo.updateListing(a.id, id(i), parse(ListingInput, body)); }

  @AdminOnly(...ops) @Post('listings/:id/status')
  status(@CurrentAdmin() a: AdminCtx, @Param('id') i: string, @Body() body: unknown) {
    return this.seo.setStatus(a.id, id(i), parse(z.object({ status: z.enum(['draft', 'published', 'hidden']) }), body).status);
  }

  @AdminOnly('owner') @Delete('listings/:id')
  remove(@CurrentAdmin() a: AdminCtx, @Param('id') i: string) { return this.seo.deleteListing(a.id, id(i)); }

  @AdminOnly(...ops) @Post('listings/from-shop/:shopId')
  fromShop(@CurrentAdmin() a: AdminCtx, @Param('shopId') s: string) { return this.seo.fromShop(a.id, id(s)); }

  /** body: { csv: "<file text>", dryRun: true|false } */
  @AdminOnly(...ops) @Post('import')
  import(@CurrentAdmin() a: AdminCtx, @Body() body: unknown) {
    const b = parse(z.object({ csv: z.string().min(10).max(5_000_000), dryRun: z.boolean().default(true) }), body);
    return this.seo.importCsv(a.id, b.csv, b.dryRun);
  }

  @AdminOnly() @Get('rates') rates() { return this.seo.listRates(); }

  /** body: { csv: "<file text>", dryRun: true|false } */
  @AdminOnly(...ops) @Post('rates/import')
  importRates(@CurrentAdmin() a: AdminCtx, @Body() body: unknown) {
    const b = parse(z.object({ csv: z.string().min(10).max(1_000_000), dryRun: z.boolean().default(true) }), body);
    return this.seo.importRates(a.id, b.csv, b.dryRun);
  }

  @AdminOnly(...ops) @Delete('rates/:id')
  deleteRate(@CurrentAdmin() a: AdminCtx, @Param('id') i: string) { return this.seo.deleteRate(a.id, id(i)); }

  @AdminOnly() @Get('reviews')
  reviews(@Query('hidden') hidden?: string, @Query('shopId') shopId?: string) { return this.seo.listReviews({ hidden, shopId: Number(shopId) || undefined }); }

  @AdminOnly('owner', 'ops', 'support') @Post('reviews/:id/visibility')
  reviewVisibility(@CurrentAdmin() a: AdminCtx, @Param('id') i: string, @Body() body: unknown) {
    const b = parse(z.object({ hidden: z.boolean(), reason: z.string().max(200).optional() }), body);
    return this.seo.hideReview(a.id, id(i), b.hidden, b.reason);
  }

  @AdminOnly() @Get('publishes') publishes() { return this.seo.publishes(); }

  @AdminOnly(...ops) @Post('publish')
  publish(@CurrentAdmin() a: AdminCtx) { return this.seo.publish(a.id); }
}

const CityInput = z.object({
  name: z.string().trim().min(2).max(60), nameHi: z.string().trim().min(1).max(60), state: z.string().trim().min(2).max(60), stateHi: z.string().trim().min(1).max(60),
  intro: z.string().max(20000).nullable().optional(), introHi: z.string().max(20000).nullable().optional(), active: z.boolean().optional(), sort: z.number().int().optional(),
  nearby: z.array(z.string().max(40)).max(5).optional(), tier: z.union([z.literal(1), z.literal(2)]).optional(),
});
const AreaInput = z.object({
  citySlug: z.string().min(2), name: z.string().trim().min(2).max(80), nameHi: z.string().trim().min(1).max(80),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).nullable().optional(), active: z.boolean().optional(),
});
const BrandInput = z.object({
  name: z.string().trim().min(2).max(80), slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).nullable().optional(),
  categories: z.array(z.string()).max(12).default([]), active: z.boolean().optional(), sort: z.number().int().optional(),
});
