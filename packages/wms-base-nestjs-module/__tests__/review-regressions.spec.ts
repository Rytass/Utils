import '../__mocks__/sqlite-column-types';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SelectQueryBuilder } from 'typeorm';
import { StockService, WMSBaseModule } from '../src';
import { LocationService } from '../src/services/location.service';

jest.mock('../src/models/warehouse-map.entity', () => ({
  WarehouseMapEntity: class MockWarehouseMapEntity {},
  WarehouseMapRepo: Symbol('MockWarehouseMapRepo'),
}));

describe('review regressions', () => {
  let module: TestingModule;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          autoLoadEntities: true,
          synchronize: true,
          logging: false,
        }),
        WMSBaseModule.forRootAsync({ useFactory: () => ({}) }),
      ],
    }).compile();
  });

  afterAll(async () => {
    await module.close();
  });

  it('should create locations that leave the id to the database', async () => {
    const locationService = module.get(LocationService);

    await locationService.create({ key: 'first' });

    await expect(locationService.create({ key: 'second' })).resolves.toHaveProperty('id');
  });

  it('should page transactions in a total order', async () => {
    const addOrderBy = jest.spyOn(SelectQueryBuilder.prototype, 'addOrderBy');

    await module.get(StockService).findTransactions({});

    expect(addOrderBy.mock.calls).toEqual([
      ['stock.createdAt', 'DESC'],
      ['stock.id', 'ASC'],
    ]);

    addOrderBy.mockRestore();
  });
});
