import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { OptionalCustomerJwtAuthGuard } from '../../common/guards';
import { LegalPreviewDto } from './dto';
import { LegalService } from './legal.service';

const PublicLegalReadThrottle = Throttle({
  default: { limit: 500, ttl: 60000 },
});

@ApiTags('Storefront Legal')
@Controller('store/legal')
export class LegalController {
  constructor(private readonly legalService: LegalService) {}

  @Post('checkout-preview')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalCustomerJwtAuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Ödeme adımı için Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi önizlemesi',
  })
  @ApiResponse({
    status: 200,
    description: 'Sunucu sepet hesabıyla doldurulmuş yasal belgeler',
  })
  async getCheckoutPreview(@Req() req: any, @Body() dto: LegalPreviewDto) {
    return this.legalService.getCheckoutPreview(dto, {
      id: req.user?.id,
      groupId: req.user?.groupId ?? null,
      email: req.user?.email ?? null,
    });
  }

  @Get(':slug')
  @PublicLegalReadThrottle
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'Yapılandırılmış yasal belge metnini getir' })
  @ApiResponse({ status: 200, description: 'LegalDocument' })
  @ApiResponse({ status: 404, description: 'Bilinmeyen yasal belge slug' })
  async getDocumentBySlug(@Param('slug') slug: string) {
    return this.legalService.getDocumentBySlug(slug);
  }
}
