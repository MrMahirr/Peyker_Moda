import { ArgumentMetadata, ValidationPipe } from '@nestjs/common';
import { ProductQueryDto } from '../../modules/products/dto';
import { CollectionQueryDto } from '../../modules/collections/dto';
import {
  CarrierQueryDto,
  ShippingRateQueryDto,
} from '../../modules/shipping/dto';

describe('ToBoolean decorator with ValidationPipe (enableImplicitConversion)', () => {
  const createPipe = () =>
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    });

  const queryMeta = (metatype: new () => unknown): ArgumentMetadata => ({
    type: 'query',
    metatype,
    data: '',
  });

  it('transforms "false" strings to boolean false on ProductQueryDto', async () => {
    const pipe = createPipe();

    const result = (await pipe.transform(
      { isActive: 'false', inStock: 'false', isFeatured: 'false' },
      queryMeta(ProductQueryDto),
    )) as ProductQueryDto;

    expect(result.isActive).toBe(false);
    expect(result.inStock).toBe(false);
    expect(result.isFeatured).toBe(false);
  });

  it('transforms "true" strings and native booleans accurately on ProductQueryDto', async () => {
    const pipe = createPipe();

    const result = (await pipe.transform(
      { isActive: 'true', inStock: true, isFeatured: false },
      queryMeta(ProductQueryDto),
    )) as ProductQueryDto;

    expect(result.isActive).toBe(true);
    expect(result.inStock).toBe(true);
    expect(result.isFeatured).toBe(false);
  });

  it('keeps invalid query values for @IsBoolean validation and leaves omitted values undefined', async () => {
    const pipe = createPipe();
    await expect(
      pipe.transform(
        { isActive: '', inStock: 'invalid' },
        queryMeta(ProductQueryDto),
      ),
    ).rejects.toMatchObject({ status: 400 });

    const result = (await pipe.transform(
      {},
      queryMeta(ProductQueryDto),
    )) as ProductQueryDto;
    expect(result.isActive).toBeUndefined();
    expect(result.inStock).toBeUndefined();
    expect(result.isFeatured).toBeUndefined();
  });

  it('transforms "false" to boolean false on CollectionQueryDto, CarrierQueryDto, and ShippingRateQueryDto', async () => {
    const pipe = createPipe();

    const collectionQuery = (await pipe.transform(
      { isActive: 'false' },
      queryMeta(CollectionQueryDto),
    )) as CollectionQueryDto;
    const carrierQuery = (await pipe.transform(
      { isActive: 'false' },
      queryMeta(CarrierQueryDto),
    )) as CarrierQueryDto;
    const rateQuery = (await pipe.transform(
      { isActive: 'false' },
      queryMeta(ShippingRateQueryDto),
    )) as ShippingRateQueryDto;

    expect(collectionQuery.isActive).toBe(false);
    expect(carrierQuery.isActive).toBe(false);
    expect(rateQuery.isActive).toBe(false);
  });
});
