import {
  Controller,
  Get,
  Post,
  Body,
  Put,
  Patch,
  Param,
  Query,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  Res,
  Delete,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { StorefrontService } from './storefront.service';
import { toPublicCustomer } from './storefront.mappers';
import {
  StoreProductQueryDto,
  UpdateCartDto,
  CheckoutDto,
  CustomerLoginDto,
  CustomerRegisterDto,
  GoogleLoginDto,
  UpdateCustomerProfileDto,
  TrackOrderDto,
  CreateCustomerAddressDto,
  UpdateCustomerAddressDto,
} from './dto';
import { CreateCustomerReturnDto } from '../returns/dto';
import {
  CustomerJwtAuthGuard,
  OptionalCustomerJwtAuthGuard,
} from '../../common/guards';
import { AuthThrottle } from '../../common/decorators';
import { streamPdfFile } from '../../common/utils';

const PublicStoreReadThrottle = Throttle({
  default: { limit: 500, ttl: 60000 },
});

@ApiTags('Storefront')
@Controller('store')
export class StorefrontController {
  constructor(private readonly storefrontService: StorefrontService) {}

  // ========== AUTHENTICATION ==========

  @Post('auth/google')
  @AuthThrottle()
  @ApiOperation({ summary: 'Google ile Giriş Yap / Kayıt Ol' })
  @ApiResponse({ status: 200, description: 'Başarılı Google girişi' })
  async loginGoogle(@Body() googleLoginDto: GoogleLoginDto) {
    return this.storefrontService.loginGoogle(googleLoginDto);
  }

  @Post('auth/login')
  @AuthThrottle()
  @ApiOperation({ summary: 'Müşteri Girişi' })
  @ApiResponse({ status: 200, description: 'Başarılı giriş' })
  async login(@Body() loginDto: CustomerLoginDto) {
    return this.storefrontService.loginCustomer(loginDto);
  }

  @Post('auth/register')
  @AuthThrottle()
  @ApiOperation({ summary: 'Müşteri Kaydı' })
  @ApiResponse({ status: 201, description: 'Başarılı kayıt' })
  async register(@Body() registerDto: CustomerRegisterDto) {
    return this.storefrontService.registerCustomer(registerDto);
  }

  @Get('auth/me')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Giriş Yapan Müşteri Bilgileri' })
  @ApiResponse({ status: 200, description: 'Müşteri bilgileri' })
  async getProfile(@Req() req: any) {
    return toPublicCustomer(req.user);
  }

  @Put('auth/profile')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Müşteri Profil Bilgilerini Güncelle' })
  async updateProfile(@Req() req: any, @Body() body: UpdateCustomerProfileDto) {
    return this.storefrontService.updateCustomerProfile(req.user.id, body);
  }

  // ========== HOME / SETTINGS ==========

  @Get('company-info')
  @PublicStoreReadThrottle
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'Şirket künyesi ve güncel yasal metin sürümü' })
  async getCompanyInfo() {
    return this.storefrontService.getCompanyInfo();
  }

  @Get('banners')
  @PublicStoreReadThrottle
  @ApiOperation({ summary: 'Banner/Hero listesi' })
  async getBanners(@Query('position') position?: string) {
    return this.storefrontService.getBanners(position);
  }

  @Get('attributes')
  @PublicStoreReadThrottle
  @ApiOperation({ summary: 'Filtreleme özellikleri (beden, renk vb.)' })
  async getAttributes(@Query('categorySlug') categorySlug?: string) {
    return this.storefrontService.getAttributes(categorySlug);
  }

  // ========== PUBLIC CONTENT ==========

  @Get('page-headers/:pageSlug')
  @PublicStoreReadThrottle
  @ApiOperation({ summary: 'Kategori sayfası banner detayı' })
  async getPageHeader(@Param('pageSlug') pageSlug: string) {
    return this.storefrontService.getPageHeader(pageSlug);
  }

  @Get('collections')
  @PublicStoreReadThrottle
  @ApiOperation({ summary: 'Ana sayfa için aktif koleksiyon listesi' })
  async getCollections() {
    return this.storefrontService.getActiveCollections();
  }

  // ========== CATEGORIES ==========

  @Get('categories')
  @PublicStoreReadThrottle
  @ApiOperation({ summary: 'Kategori listesi (tree yapısı)' })
  async getCategories() {
    return this.storefrontService.getCategories();
  }

  @Get('categories/:slug')
  @PublicStoreReadThrottle
  @ApiOperation({ summary: 'Kategori detayı' })
  async getCategoryBySlug(@Param('slug') slug: string) {
    return this.storefrontService.getCategoryBySlug(slug);
  }

  @Get('collections/:slug')
  @UseGuards(OptionalCustomerJwtAuthGuard)
  @PublicStoreReadThrottle
  @ApiOperation({ summary: 'Koleksiyon/Kampanya detayı' })
  async getCollectionBySlug(@Req() req: any, @Param('slug') slug: string) {
    return this.storefrontService.getCollectionBySlug(
      slug,
      req.user?.groupId ?? null,
    );
  }

  // ========== PRODUCTS ==========

  @Get('products')
  @UseGuards(OptionalCustomerJwtAuthGuard)
  @PublicStoreReadThrottle
  @ApiOperation({ summary: 'Ürün listesi (filtreleme, sayfalama)' })
  async getProducts(@Req() req: any, @Query() query: StoreProductQueryDto) {
    return this.storefrontService.getProducts(query, req.user?.groupId ?? null);
  }

  @Get('products/:slug')
  @UseGuards(OptionalCustomerJwtAuthGuard)
  @PublicStoreReadThrottle
  @ApiOperation({ summary: 'Ürün detayı' })
  async getProductBySlug(@Req() req: any, @Param('slug') slug: string) {
    return this.storefrontService.getProductBySlug(
      slug,
      req.user?.groupId ?? null,
    );
  }

  @Post('products/:slug/view')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Ürün görüntülenme sayacını artır' })
  @ApiResponse({ status: 204, description: 'Görüntülenme kaydedildi' })
  @ApiResponse({ status: 404, description: 'Ürün bulunamadı' })
  async recordProductView(@Param('slug') slug: string): Promise<void> {
    await this.storefrontService.recordProductView(slug);
  }

  // ========== FAVORITES ==========

  @Get('favorites')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Müşterinin Favorileri' })
  async getFavorites(@Req() req: any) {
    return this.storefrontService.getFavorites(
      req.user.id,
      req.user.groupId ?? null,
    );
  }

  @Post('favorites/:productId')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Favorilere Ekle' })
  async addFavorite(@Req() req: any, @Param('productId') productId: string) {
    return this.storefrontService.addFavorite(req.user.id, productId);
  }

  @Delete('favorites/:productId')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Favorilerden Çıkar' })
  async removeFavorite(@Req() req: any, @Param('productId') productId: string) {
    return this.storefrontService.removeFavorite(req.user.id, productId);
  }

  // ========== ADDRESSES ==========

  @Get('addresses')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Müşterinin Adresleri' })
  async getAddresses(@Req() req: any) {
    return this.storefrontService.getAddresses(req.user.id);
  }

  @Post('addresses')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Yeni Adres Ekle' })
  async addAddress(@Req() req: any, @Body() body: CreateCustomerAddressDto) {
    return this.storefrontService.addAddress(req.user.id, body);
  }

  @Put('addresses/:id')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Adres Güncelle' })
  async updateAddress(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: UpdateCustomerAddressDto,
  ) {
    return this.storefrontService.updateAddress(req.user.id, id, body);
  }

  @Delete('addresses/:id')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Adres Sil' })
  async deleteAddress(@Req() req: any, @Param('id') id: string) {
    return this.storefrontService.deleteAddress(req.user.id, id);
  }

  @Patch('addresses/:id/default')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Varsayılan Adres Yap' })
  async setDefaultAddress(@Req() req: any, @Param('id') id: string) {
    return this.storefrontService.setDefaultAddress(req.user.id, id);
  }

  // ========== CART ==========

  @Get('shipping-info')
  @PublicStoreReadThrottle
  @ApiOperation({ summary: 'Kargo ücreti ve ücretsiz kargo eşik bilgisi' })
  async getShippingInfo() {
    return this.storefrontService.getShippingInfo();
  }

  @Post('cart/calculate')
  @UseGuards(OptionalCustomerJwtAuthGuard)
  @ApiOperation({ summary: 'Sepet hesapla' })
  async calculateCart(
    @Req() req: any,
    @Body() cartDto: UpdateCartDto,
    @Query('coupon') couponCode?: string,
  ) {
    return this.storefrontService.calculateCart(
      cartDto.items,
      couponCode ?? cartDto.couponCode,
      req.user?.groupId ?? null,
      req.user?.id,
    );
  }

  // ========== CHECKOUT ==========

  @Post('checkout')
  @UseGuards(OptionalCustomerJwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Sipariş oluştur' })
  @ApiResponse({ status: 201, description: 'Sipariş oluşturuldu' })
  async checkout(
    @Req() req: any,
    @Body() checkoutDto: CheckoutDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.storefrontService.checkout(
      checkoutDto,
      req.user?.id,
      req.user?.groupId ?? null,
      idempotencyKey,
      req.ip || req.socket?.remoteAddress,
    );
  }

  // ========== ORDER TRACKING ==========

  @Get('orders')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Müşterinin Siparişleri' })
  async getOrders(@Req() req: any) {
    return this.storefrontService.getCustomerOrders(req.user.id);
  }

  @Get('orders/:id/payment-status')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Sipariş Ödeme Durumu' })
  async getOrderPaymentStatus(@Req() req: any, @Param('id') orderId: string) {
    return this.storefrontService.getOrderPaymentStatus(req.user.id, orderId);
  }

  @Get('orders/:id/contract')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Sipariş Mesafeli Satış Sözleşmesi Kaydı' })
  async getOrderContract(@Req() req: any, @Param('id') orderId: string) {
    return this.storefrontService.getOrderContract(req.user.id, orderId);
  }

  @Post('orders/track')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Sipariş takibi' })
  async trackOrder(@Body() trackOrderDto: TrackOrderDto) {
    return this.storefrontService.trackOrder(
      trackOrderDto.orderNumber,
      trackOrderDto.phone,
    );
  }

  @Post('orders/:id/cancel-pending')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerJwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Ödenmemiş Bekleyen Siparişi İptal Et' })
  @ApiResponse({ status: 200, description: '{ id, status: "CANCELLED" }' })
  @ApiResponse({
    status: 409,
    description: 'Siparişin ödemesi işleniyor veya tamamlandı',
  })
  async cancelPendingOrder(@Req() req: any, @Param('id') orderId: string) {
    return this.storefrontService.cancelPendingOrder(req.user.id, orderId);
  }

  @Post('orders/:id/return')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'İade Talebi Oluştur' })
  async createReturn(
    @Req() req: any,
    @Param('id') orderId: string,
    @Body() body: CreateCustomerReturnDto,
  ) {
    return this.storefrontService.createReturn(req.user.id, orderId, body);
  }

  @Get('orders/:id/invoice')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Sipariş Faturası Bilgisi Al' })
  async getOrderInvoice(@Req() req: any, @Param('id') orderId: string) {
    return this.storefrontService.getOrderInvoice(req.user.id, orderId);
  }

  @Get('orders/:id/invoice/pdf')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Sipariş Faturası PDF İndir' })
  @ApiResponse({ status: 200, description: 'Fatura PDF dosyası' })
  async downloadOrderInvoicePdf(
    @Req() req: any,
    @Param('id') orderId: string,
    @Res() res: Response,
  ) {
    const { filePath, filename } =
      await this.storefrontService.getOrderInvoicePdf(req.user.id, orderId);
    streamPdfFile(res, filePath, filename);
  }
}
