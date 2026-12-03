import { Controller, Get, Patch, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SettingsService } from './settings.service';
import { TaxSettingsService } from './tax-settings.service';
import { UpdateSettingsDto, UpdateTaxRateDto } from './dto';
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
}
