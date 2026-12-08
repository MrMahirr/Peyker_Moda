import { Controller, Get, Patch, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SettingsService } from './settings.service';
import { TaxSettingsService } from './tax-settings.service';
import { ShippingSettingsService } from './shipping-settings.service';
import { PaymentSettingsService } from './payment-settings.service';
import { CompanyInfoService } from './company-info.service';
import {
  UpdateCompanyInfoDto,
  UpdatePaymentSettingsDto,
  UpdateSettingsDto,
  UpdateShippingSettingsDto,
  UpdateTaxRateDto,
} from './dto';
import { JwtAuthGuard, RolesGuard } from '../../common/guards';
import { Roles } from '../../common/decorators';

@ApiTags('Settings')
@Controller('settings')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth('JWT-auth')
export class SettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly taxSettingsService: TaxSettingsService,
    private readonly shippingSettingsService: ShippingSettingsService,
    private readonly paymentSettingsService: PaymentSettingsService,
    private readonly companyInfoService: CompanyInfoService,
  ) {}

  @Get()
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Magaza ayarlari' })
  async getSettings() {
    return this.settingsService.getSettings();
  }

  @Patch()
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Magaza ayarlarini guncelle' })
  async updateSettings(@Body() dto: UpdateSettingsDto) {
    return this.settingsService.updateSettings(dto);
  }

  @Get('tax')
  @Roles('admin', 'manager', 'staff', 'cashier')
  @ApiOperation({ summary: 'Gecerli KDV oranini getir' })
  async getTaxRate() {
    const taxRate = await this.taxSettingsService.getTaxRate();
    return { taxRate };
  }

  @Patch('tax')
  @Roles('admin')
  @ApiOperation({ summary: 'Gecerli KDV oranini guncelle (sadece admin)' })
  async updateTaxRate(@Body() dto: UpdateTaxRateDto) {
    const taxRate = await this.taxSettingsService.setTaxRate(dto.taxRate);
    return { taxRate };
  }

  @Get('shipping')
  @Roles('admin', 'manager', 'staff')
  @ApiOperation({ summary: 'Kargo ayarlarini getir' })
  async getShippingSettings() {
    return this.shippingSettingsService.getSettings();
  }

  @Patch('shipping')
  @Roles('admin')
  @ApiOperation({ summary: 'Kargo ayarlarini guncelle (sadece admin)' })
  async updateShippingSettings(@Body() dto: UpdateShippingSettingsDto) {
    return this.shippingSettingsService.updateSettings(dto);
  }

  @Get('payment')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Odeme ayarlarini getir' })
  async getPaymentSettings() {
    return this.paymentSettingsService.getSettings();
  }

  @Patch('payment')
  @Roles('admin')
  @ApiOperation({ summary: 'Odeme ayarlarini guncelle (sadece admin)' })
  async updatePaymentSettings(@Body() dto: UpdatePaymentSettingsDto) {
    return this.paymentSettingsService.updateSettings(dto);
  }

  @Get('company')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Sirket kunyesi bilgilerini getir' })
  async getCompanyInfo() {
    return this.companyInfoService.getCompanyInfo();
  }

  @Patch('company')
  @Roles('admin')
  @ApiOperation({
    summary: 'Sirket kunyesi bilgilerini guncelle (sadece admin)',
  })
  async updateCompanyInfo(@Body() dto: UpdateCompanyInfoDto) {
    return this.companyInfoService.updateCompanyInfo(dto);
  }
}
