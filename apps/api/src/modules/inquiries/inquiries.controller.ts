import { Body, Controller, Delete, Get, Headers, HttpCode, HttpStatus, Param, Patch, Post, Query, Res } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedAdmin } from '../../common/auth/authenticated-admin.js';
import { Client, type ClientInfo, CurrentAdmin, Public, RequirePermissions } from '../../common/auth/decorators.js';
import { ValidationFailedError } from '../../common/errors/app-error.js';
import { paginationMetaSchema } from '../../common/http/pagination.js';
import { RawResponse } from '../../common/interceptors/response-envelope.interceptor.js';
import { PERMISSIONS } from '../access-control/permissions.js';
import { uuidParam } from '../auth/auth.schemas.js';
import {
  exportInquiriesQuery,
  type ExportInquiriesQuery,
  inquirySchema,
  inquiryStatsSchema,
  inquirySummarySchema,
  listInquiriesQuery,
  type ListInquiriesQuery,
  noteSchema,
  submitInquirySchema,
  type SubmitInquiryBody,
  updateInquirySchema,
  type UpdateInquiryBody,
} from './inquiries.schemas.js';
import { InquiriesService } from './inquiries.service.js';
import { InquiryRateLimiter, InquiryRateLimitedError } from './inquiry-rate-limiter.js';

const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,128}$/;

@ApiTags('Public')
@Public()
@Controller('public/inquiries')
export class PublicInquiriesController {
  constructor(
    private readonly inquiries: InquiriesService,
    private readonly limiter: InquiryRateLimiter,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Submit an inquiry (quotation, sample, partnership, general)', operationId: 'publicSubmitInquiry' })
  @ApiHeader({ name: 'Idempotency-Key', required: false, description: 'Same key = same inquiry (protects against double submits)' })
  @ApiCreatedResponse({ standardSchema: z.object({ data: z.object({ id: z.uuid(), receivedAt: z.iso.datetime() }) }) })
  @ApiTooManyRequestsResponse({ description: 'INQUIRY_RATE_LIMITED; see Retry-After' })
  async submit(
    @Body({ schema: submitInquirySchema }) body: SubmitInquiryBody,
    @Client() client: ClientInfo,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (idempotencyKey !== undefined && !IDEMPOTENCY_KEY.test(idempotencyKey)) {
      throw new ValidationFailedError([{ path: 'Idempotency-Key', message: 'Use 8–128 letters, digits, _ or -.' }]);
    }
    try {
      this.limiter.take(client.ip ?? 'unknown');
    } catch (error) {
      if (error instanceof InquiryRateLimitedError) res.setHeader('Retry-After', String(error.retryAfterSeconds));
      throw error;
    }
    return this.inquiries.submit(body, { ip: client.ip, userAgent: client.userAgent, idempotencyKey });
  }
}

const oneInquiry = z.object({ data: inquirySchema });

@ApiTags('Admin: inquiries')
@RequirePermissions(PERMISSIONS.INQUIRIES_READ)
@Controller('admin/inquiries')
export class AdminInquiriesController {
  constructor(private readonly inquiries: InquiriesService) {}

  @Get()
  @ApiOperation({ summary: 'List inquiries, newest first (spam only with ?status=SPAM)', operationId: 'adminListInquiries' })
  @ApiOkResponse({ standardSchema: z.object({ data: z.array(inquirySummarySchema), meta: paginationMetaSchema }) })
  list(@Query({ schema: listInquiriesQuery }) query: ListInquiriesQuery) {
    return this.inquiries.list(query);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Counts per status and the e-mail queue', operationId: 'adminInquiryStats' })
  @ApiOkResponse({ standardSchema: z.object({ data: inquiryStatsSchema }) })
  stats() {
    return this.inquiries.stats();
  }

  @Get('export.csv')
  @RequirePermissions(PERMISSIONS.INQUIRIES_MANAGE)
  @RawResponse()
  @ApiOperation({ summary: 'Download the (filtered) inquiries as CSV', operationId: 'adminExportInquiries' })
  @ApiOkResponse({ description: 'text/csv' })
  async export(
    @Query({ schema: exportInquiriesQuery }) query: ExportInquiriesQuery,
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Res() res: Response,
  ): Promise<void> {
    const { csv } = await this.inquiries.exportCsv(query, admin.id);
    // The office's calendar day (Asia/Dhaka), as YYYY-MM-DD.
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
    res.status(200);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="inquiries-${day}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One inquiry with notes and e-mail status', operationId: 'adminGetInquiry' })
  @ApiOkResponse({ standardSchema: oneInquiry })
  get(@Param('id', { schema: uuidParam }) id: string) {
    return this.inquiries.get(id);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.INQUIRIES_MANAGE)
  @ApiOperation({ summary: 'Change the status and/or who handles it', operationId: 'adminUpdateInquiry' })
  @ApiOkResponse({ standardSchema: oneInquiry })
  update(@Param('id', { schema: uuidParam }) id: string, @Body({ schema: updateInquirySchema }) body: UpdateInquiryBody) {
    return this.inquiries.update(id, body);
  }

  @Post(':id/notes')
  @RequirePermissions(PERMISSIONS.INQUIRIES_MANAGE)
  @ApiOperation({ summary: 'Add an internal note', operationId: 'adminAddInquiryNote' })
  @ApiCreatedResponse({ standardSchema: oneInquiry })
  addNote(
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: noteSchema }) body: z.infer<typeof noteSchema>,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ) {
    return this.inquiries.addNote(id, body.body, admin.id);
  }

  @Post(':id/emails/:emailId/retry')
  @RequirePermissions(PERMISSIONS.INQUIRIES_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send a failed e-mail again', operationId: 'adminRetryInquiryEmail' })
  @ApiOkResponse({ standardSchema: oneInquiry })
  retry(@Param('id', { schema: uuidParam }) id: string, @Param('emailId', { schema: uuidParam }) emailId: string) {
    return this.inquiries.retryEmail(id, emailId);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.INQUIRIES_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Erase an inquiry with its notes and e-mails (data-erasure requests)', operationId: 'adminDeleteInquiry' })
  @ApiNoContentResponse()
  async remove(@Param('id', { schema: uuidParam }) id: string): Promise<void> {
    await this.inquiries.delete(id);
  }
}
