import '../__mocks__/sqlite-column-types';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomLocationEntity, locationMock } from '../__mocks__/location.mock';
import { materialMock } from '../__mocks__/material.mock';
import { MaterialService, OrderEntity, OrderService, WMSBaseModule } from '../src';
import {
  LocationAlreadyExistedError,
  LocationCannotArchiveError,
  LocationNotFoundError,
} from '../src/constants/errors/base.error';
import { LocationEntity } from '../src/models/location.entity';
import { LocationService } from '../src/services/location.service';

jest.mock('../src/models/warehouse-map.entity', () => ({
  WarehouseMapEntity: class MockWarehouseMapEntity {},
  WarehouseMapRepo: Symbol('MockWarehouseMapRepo'),
}));

describe('location', () => {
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
        WMSBaseModule.forRootAsync({
          imports: [TypeOrmModule.forFeature([LocationEntity, CustomLocationEntity])],
          useFactory: () => ({
            locationEntity: CustomLocationEntity,
          }),
          inject: [],
        }),
      ],
    }).compile();
  });

  it('should create nested custom location entities', async () => {
    const locationService = module.get<LocationService<CustomLocationEntity>>(LocationService);

    const parent = await locationService.create(locationMock.parent);

    const child = await locationService.create(locationMock.child1);

    expect(parent).toHaveProperty('id', 'Parent');
    expect(parent).toHaveProperty('customField', 'Top Level');

    expect(child).toHaveProperty('id', 'Child1');
    expect(child).toHaveProperty('customField', 'customField');
    expect(child).toHaveProperty('parentId', 'Parent');
  });

  it('should throw error when creating duplicate location', async () => {
    const locationService = module.get<LocationService<CustomLocationEntity>>(LocationService);

    await locationService.create(locationMock.duplicate);

    await expect(locationService.create(locationMock.duplicate)).rejects.toThrow(LocationAlreadyExistedError);
  });

  it('should throw error when archiving location has stocks', async () => {
    const locationService = module.get<LocationService<CustomLocationEntity>>(LocationService);

    const orderService = module.get<OrderService>(OrderService);
    const materialService = module.get<MaterialService>(MaterialService);

    await locationService.create(locationMock.locationWithStock);

    await materialService.create(materialMock.m1);

    await orderService.createOrder(OrderEntity, {
      order: {},
      batches: [
        {
          id: 'BatchId',
          key: 'BatchId',
          locationId: locationMock.locationWithStock.id,
          materialId: materialMock.m1.id,
          quantity: 1,
        },
      ],
    });

    await expect(locationService.archive(locationMock.locationWithStock.id)).rejects.toThrow(
      LocationCannotArchiveError,
    );
  });

  it('should successfully archive location with no stocks', async () => {
    const locationService = module.get<LocationService<CustomLocationEntity>>(LocationService);

    await locationService.create({
      id: 'EmptyLocation',
      key: 'EmptyLocation',
      customField: 'Empty Location for Archiving',
    });

    await expect(locationService.archive('EmptyLocation')).resolves.toBeUndefined();
  });

  it('should successfully unarchive location', async () => {
    const locationService = module.get<LocationService<CustomLocationEntity>>(LocationService);

    // First create and archive a location
    await locationService.create({
      id: 'LocationToUnarchive',
      key: 'LocationToUnarchive',
      customField: 'Location for Unarchiving Test',
    });

    await locationService.archive('LocationToUnarchive');

    // Then unarchive it
    const unArchivedLocation = await locationService.unArchive('LocationToUnarchive');

    expect(unArchivedLocation).toHaveProperty('id', 'LocationToUnarchive');
    expect(unArchivedLocation).toHaveProperty('customField', 'Location for Unarchiving Test');
  });

  it('should throw LocationNotFoundError when trying to unarchive non-existent location', async () => {
    const locationService = module.get<LocationService<CustomLocationEntity>>(LocationService);

    await expect(locationService.unArchive('NonExistentLocation')).rejects.toThrow(LocationNotFoundError);
  });

  it('should throw LocationNotFoundError when creating location with non-existent parentId', async () => {
    const locationService = module.get<LocationService<CustomLocationEntity>>(LocationService);

    await expect(
      locationService.create({
        id: 'TestLocation',
        key: 'TestLocation',
        customField: 'Test Location',
        parentId: 'NonExistentParent',
      }),
    ).rejects.toThrow(LocationNotFoundError);
  });

  it('should create location without parentId successfully', async () => {
    const locationService = module.get<LocationService<CustomLocationEntity>>(LocationService);

    const location = await locationService.create({
      id: 'RootLocation',
      key: 'RootLocation',
      customField: 'Root Location Without Parent',
    });

    expect(location).toHaveProperty('id', 'RootLocation');
    expect(location).toHaveProperty('customField', 'Root Location Without Parent');
  });

  it('should throw LocationNotFoundError when trying to archive non-existent location', async () => {
    const locationService = module.get<LocationService<CustomLocationEntity>>(LocationService);

    await expect(locationService.archive('NonExistentLocationToArchive')).rejects.toThrow(LocationNotFoundError);
  });

  it('should archive location and all its descendants', async () => {
    const locationService = module.get<LocationService<CustomLocationEntity>>(LocationService);

    // Create parent location
    await locationService.create({
      id: 'ParentForDescendants',
      key: 'ParentForDescendants',
      customField: 'Parent with Descendants',
    });

    // Create child location
    await locationService.create({
      id: 'ChildForDescendants',
      key: 'ChildForDescendants',
      customField: 'Child for Archiving Test',
      parentId: 'ParentForDescendants',
    });

    // Create grandchild location
    await locationService.create({
      id: 'GrandchildForDescendants',
      key: 'GrandchildForDescendants',
      customField: 'Grandchild for Archiving Test',
      parentId: 'ChildForDescendants',
    });

    // Archive the parent (should archive all descendants)
    await expect(locationService.archive('ParentForDescendants')).resolves.toBeUndefined();

    // All descendants should be archived, so we should be able to unarchive them
    await expect(locationService.unArchive('ParentForDescendants')).resolves.toBeDefined();
    await expect(locationService.unArchive('ChildForDescendants')).resolves.toBeDefined();
    await expect(locationService.unArchive('GrandchildForDescendants')).resolves.toBeDefined();
  });

  it('should handle empty location creation properly', async () => {
    const locationService = module.get<LocationService<CustomLocationEntity>>(LocationService);

    const location = await locationService.create({
      id: 'MinimalLocation',
      key: 'MinimalLocation',
      customField: '', // Empty custom field
    });

    expect(location).toHaveProperty('id', 'MinimalLocation');
    expect(location).toHaveProperty('customField', '');
  });

  afterAll(async () => {
    await module.close();
  });
});
