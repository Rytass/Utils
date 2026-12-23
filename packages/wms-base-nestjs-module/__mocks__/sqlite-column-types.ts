import { getMetadataArgsStorage } from 'typeorm';
import { LocationEntity } from '../src/models/location.entity';
import { MaterialEntity } from '../src/models/material.entity';
import { StockEntity } from '../src/models/stock.entity';
import { WarehouseMapEntity } from '../src/models/warehouse-map.entity';

const TARGETS: unknown[] = [LocationEntity, MaterialEntity, StockEntity, WarehouseMapEntity];

// The specs run on SQLite, which has no timestamptz. Map it to datetime here so
// the entities keep the PostgreSQL type they ship with.
getMetadataArgsStorage()
  .columns.filter(column => TARGETS.includes(column.target) && column.options.type === 'timestamptz')
  .forEach(column => {
    column.options.type = 'datetime';
  });
